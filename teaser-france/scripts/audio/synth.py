#!/usr/bin/env python3
"""
Procedural score + sound design for the "France" teaser, 48 kHz stereo.

Everything is synthesised here (no samples, no voice). Cue times come from
src/config.ts through build/config.json (run `npm run export-config` first;
`npm run audio` does both).

Outputs
  out/audio/stems/{music,hits,sfx,heartbeat}.wav   (24-bit, same gain as in the mix)
  out/audio/mix.wav                                (24-bit, -14 LUFS, true peak <= ceiling)

If assets/audio/music.(wav|mp3|flac|ogg|m4a) exists it replaces the synthesised
score (the "music" stem); every SFX, hit and heartbeat is kept, and the planned
silences stay digitally silent.
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((ROOT / "build" / "config.json").read_text(encoding="utf-8"))
A = CFG["AUDIO"]
C = CFG["CUES"]
TC = CFG["TITLE_CUES"]
SR = int(A["sampleRate"])
DUR = CFG["VIDEO"]["durationInFrames"] / CFG["VIDEO"]["fps"]
N = int(round(DUR * SR))
TAU = 2 * np.pi

SILENCES = [(C["slip"], C["impact"]), (C["blackout"][0], C["blackout"][1])]


# ----------------------------------------------------------------------------- basics
def T(d: float) -> np.ndarray:
    return np.arange(int(round(d * SR))) / SR


def R(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def _sos(kind: str, f, order=2):
    return signal.butter(order, f, kind, fs=SR, output="sos")


def lp(x, f, o=2):
    return signal.sosfilt(_sos("lowpass", min(f, SR * 0.45), o), x, axis=0)


def hp(x, f, o=2):
    return signal.sosfilt(_sos("highpass", f, o), x, axis=0)


def bp(x, lo, hi, o=2):
    return signal.sosfilt(_sos("bandpass", [lo, min(hi, SR * 0.45)], o), x, axis=0)


def peak(x, f, q):
    b, a = signal.iirpeak(f, q, fs=SR)
    return signal.lfilter(b, a, x, axis=0)


def ramp(n, a, b):
    return np.linspace(a, b, n)


def env_ar(t, att, rel, dur):
    """Cosine attack / release envelope over a note of length dur."""
    e = np.ones_like(t)
    if att > 0:
        e *= np.where(t < att, 0.5 - 0.5 * np.cos(np.pi * np.clip(t / att, 0, 1)), 1)
    if rel > 0:
        e *= np.where(t > dur - rel, 0.5 + 0.5 * np.cos(np.pi * np.clip((t - (dur - rel)) / rel, 0, 1)), 1)
    return e


def pan2(x, p=0.0):
    a = (np.clip(p, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def slow_noise(n, rate_hz, seed):
    """Smooth random curve in [-1, 1] (control signal)."""
    g = R(seed)
    k = max(2, int(n / SR * rate_hz) + 2)
    pts = g.uniform(-1, 1, k)
    xs = np.linspace(0, n, k)
    return np.interp(np.arange(n), xs, pts)


def saw(ph):
    return 2.0 * ((ph / TAU) % 1.0) - 1.0


def phase(freq):
    return TAU * np.cumsum(freq) / SR


def rbj_lp(fc, q):
    w0 = TAU * fc / SR
    al = np.sin(w0) / (2 * q)
    cw = np.cos(w0)
    b = np.array([(1 - cw) / 2, 1 - cw, (1 - cw) / 2])
    a = np.array([1 + al, -2 * cw, 1 - al])
    return np.concatenate([b / a[0], a / a[0]])


def tv_lp(x, fc, q=0.9, block=128, stages=2):
    """Time-varying resonant low-pass (block-wise biquads, state carried)."""
    y = np.zeros_like(x)
    zi = np.zeros((stages, 2))
    for i in range(0, len(x), block):
        s = rbj_lp(float(np.clip(fc[i], 20, SR * 0.45)), q)
        sos = np.tile(s, (stages, 1))
        y[i : i + block], zi = signal.sosfilt(sos, x[i : i + block], zi=zi)
    return y


# ----------------------------------------------------------------------------- reverbs
def make_ir(rt60, seed, pre=0.015, hf=0.5, width=1.0, onset=0.012):
    L = int(rt60 * 1.2 * SR)
    t = np.arange(L) / SR
    g = R(seed)
    out = np.zeros((L, 2))
    for ch in range(2):
        nz = g.standard_normal(L)
        lo = lp(nz, 1600)
        hi = nz - lo
        ir = lo * np.exp(-6.91 * t / rt60) + 0.8 * hi * np.exp(-6.91 * t / (rt60 * hf))
        ir *= 1 - np.exp(-t / onset)
        out[:, ch] = ir
    mid = out.mean(axis=1, keepdims=True)
    out = mid + (out - mid) * width
    out /= np.sqrt((out**2).sum(axis=0, keepdims=True))
    return np.concatenate([np.zeros((int(pre * SR), 2)), out])


IR = {
    "cave": make_ir(5.8, 11, pre=0.045, hf=0.32, onset=0.03),
    "hall": make_ir(5.5, 12, pre=0.025, hf=0.5),
    "big": make_ir(7.5, 13, pre=0.035, hf=0.38, onset=0.02),
    "plate": make_ir(4.2, 14, pre=0.01, hf=0.75, onset=0.006),
    "room": make_ir(0.5, 15, pre=0.003, hf=0.5, onset=0.002),
    "street": make_ir(1.7, 16, pre=0.014, hf=0.4, onset=0.01),
}


def verb(x, kind, wet=0.3, dry=1.0, pan=0.0):
    """Dry (panned) + reverb (decorrelated stereo). Output is longer than input by the tail."""
    ir = IR[kind]
    mono = x if x.ndim == 1 else x.mean(axis=1)
    wetsig = np.stack([signal.fftconvolve(mono, ir[:, ch]) for ch in range(2)], axis=1)
    drys = pan2(x, pan) if x.ndim == 1 else x
    out = wetsig * wet
    out[: len(drys)] += drys * dry
    return out


# ----------------------------------------------------------------------------- buses
STEMS = ["music", "hits", "sfx", "heartbeat"]
# sections: content in A is hard-cut at the slip; C is hard-cut at the blackout
SECTIONS = {"A": C["slip"], "B": None, "C": C["blackout"][0], "D": None}
BUS = {(s, k): np.zeros((N, 2)) for s in STEMS for k in SECTIONS}


def add(stem, sect, t0, sig, gain=1.0, pan=0.0):
    if sig.ndim == 1:
        sig = pan2(sig, pan)
    i0 = int(round(t0 * SR))
    s0 = max(0, -i0)
    i0 = max(0, i0)
    n = min(len(sig) - s0, N - i0)
    if n > 0:
        BUS[(stem, sect)][i0 : i0 + n] += sig[s0 : s0 + n] * gain


def hard_cut(x, at, fade_ms=6.0):
    i = int(round(at * SR))
    f = int(fade_ms * 1e-3 * SR)
    x = x.copy()
    x[i - f : i] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, f)))[:, None]
    x[i:] = 0
    return x


# ----------------------------------------------------------------------------- instruments
def thump(f0, f1, dur, tau, seed, click=0.6):
    t = T(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.035)
    ph = phase(f)
    e = (1 - np.exp(-t / 0.004)) * np.exp(-t / tau)
    x = np.sin(ph) * e + 0.3 * np.sin(2 * ph) * e * np.exp(-t / 0.05)
    nz = lp(R(seed).standard_normal(len(t)), 240) * np.exp(-t / 0.012) * click * 3
    return x + nz


def heartbeat(gain=1.0, gap=0.29, seed=0, deep=1.0):
    lub = thump(64 * deep, 38 * deep, 0.45, 0.095, seed)
    dub = thump(76 * deep, 45 * deep, 0.45, 0.075, seed + 1) * 0.7
    out = np.zeros(len(lub) + int(gap * SR))
    out[: len(lub)] += lub
    i = int(gap * SR)
    out[i : i + len(dub)] += dub
    out = np.tanh(2.4 * out) / np.tanh(2.4)  # harmonics so phones hear it
    return lp(out, 420) * gain


def drone_sub(dur, seed):
    t = T(dur)
    g = R(seed)
    wob = slow_noise(len(t), 0.25, seed)
    x = (
        np.sin(TAU * 36.71 * t)
        + 0.55 * np.sin(TAU * 73.42 * t + 0.8 * np.sin(TAU * 0.09 * t))
        + 0.22 * np.sin(TAU * 110.2 * t + 1.1)
        + 0.12 * np.sin(TAU * 146.9 * t + 0.3 * wob)
    )
    x *= 1 + 0.15 * np.sin(TAU * 0.071 * t + 1.3) + 0.1 * wob
    rumble = lp(g.standard_normal(len(t)), 90, 4) * 0.9
    air = bp(g.standard_normal(len(t)), 200, 900) * 0.012
    L = x + rumble + air
    Rr = np.roll(x, 37) + lp(g.standard_normal(len(t)), 90, 4) * 0.9 + air
    return np.stack([L, Rr], axis=1)


def bowed(freq, dur, seed, att=1.6, rel=1.6, vib=0.0035, voices=3, bright=3200):
    """Cello-like bowed tone: detuned saws, vibrato, bow noise, body resonances."""
    t = T(dur)
    g = R(seed)
    out = np.zeros(len(t))
    vib_on = np.clip(t / 1.2, 0, 1)
    for v in range(voices):
        cents = (v - (voices - 1) / 2) * 6 + g.uniform(-1.5, 1.5)
        f = freq * 2 ** (cents / 1200)
        f = f * (1 + vib * vib_on * np.sin(TAU * g.uniform(4.6, 5.4) * t + g.uniform(0, TAU)))
        f = f * (1 + 0.0012 * slow_noise(len(t), 0.6, seed + 10 + v))
        out += saw(phase(f) + g.uniform(0, TAU))
    out /= voices
    pressure = 0.8 + 0.2 * slow_noise(len(t), 1.3, seed + 3)
    bow = bp(g.standard_normal(len(t)), 900, 4200) * 0.05 * pressure
    x = (out + bow) * pressure
    body = 0.45 * x + 1.4 * peak(x, 210, 2.2) + 1.0 * peak(x, 430, 2.5) + 0.7 * peak(x, 980, 3.0) + 0.35 * peak(x, 2400, 3.0)
    body = lp(body, bright, 2)
    return body * env_ar(t, att, rel, dur)


def braam(dur, seed):
    t = T(dur)
    g = R(seed)
    x = np.zeros(len(t))
    for f, a in [(36.71, 1.0), (55.0, 0.55), (73.42, 0.85), (110.0, 0.5), (146.83, 0.32)]:
        for c in (-11, 0, 9):
            x += a * saw(TAU * f * 2 ** (c / 1200) * t + g.uniform(0, TAU))
    x /= 6
    sweep = np.where(t < 0.28, (t / 0.28) ** 0.7, np.exp(-(t - 0.28) / 1.3))
    fc = 110 + 2600 * sweep
    y = tv_lp(x, fc, q=1.3)
    y = np.tanh(2.6 * y)
    e = (1 - np.exp(-t / 0.015)) * np.exp(-t / 2.6)
    return y * e


def boom(dur, f0, f1, tau, seed, punch=0.6):
    t = T(dur)
    f = f1 + (f0 - f1) * np.exp(-t / 0.14)
    x = np.sin(phase(f)) * np.exp(-t / tau) * (1 - np.exp(-t / 0.003))
    x = np.tanh(1.9 * x)
    hit = lp(R(seed).standard_normal(len(t)), 500) * np.exp(-t / 0.045) * punch * 3
    return x + hit


def fire(dur, seed, rate=24.0, roar=0.35, crack=1.0):
    t = T(dur)
    g = R(seed)
    out = np.zeros((len(t), 2))
    flutter = 0.6 + 0.4 * slow_noise(len(t), 3.0, seed + 1)
    rr = bp(g.standard_normal(len(t)), 120, 900) * roar * flutter
    out += np.stack([rr, np.roll(rr, 211)], axis=1)
    n = g.poisson(rate * dur)
    for _ in range(n):
        at = g.uniform(0, dur)
        L = int(g.uniform(0.0008, 0.006) * SR)
        a = min(1.0, g.pareto(2.6) * 0.12) * crack
        b = g.standard_normal(L) * np.exp(-np.arange(L) / (L * 0.3))
        b = hp(b, g.uniform(1200, 3500))
        if g.random() < 0.15:  # deeper pop
            L2 = int(0.02 * SR)
            b = np.concatenate([b, bp(g.standard_normal(L2), 250, 1400) * np.exp(-np.arange(L2) / (0.004 * SR)) * 0.8])
        i = int(at * SR)
        j = min(len(t), i + len(b))
        out[i:j] += pan2(b[: j - i] * a, g.uniform(-0.6, 0.6))
    return out


def drip(seed, f0=1300, f1=2900, tau=0.022, splash=0.0):
    t = T(0.25)
    g = R(seed)
    f = f0 + (f1 - f0) * (1 - np.exp(-t / 0.028))
    x = np.sin(phase(f)) * np.exp(-t / tau) * (1 - np.exp(-t / 0.0008))
    x += hp(g.standard_normal(len(t)), 3000) * np.exp(-t / 0.0012) * 0.25
    if splash:
        x += bp(g.standard_normal(len(t)), 1200, 7000) * np.exp(-t / 0.035) * splash
    return x


RING = [(1.0, 3.8, 1.0), (2.83, 2.3, 0.6), (5.42, 1.25, 0.4), (8.77, 0.6, 0.26), (12.87, 0.3, 0.14)]


def ring(f0, dur, seed, amp=1.0, decay=1.0, strike=0.35):
    """Thin gold bangle: in-plane flexural ring modes (inharmonic), twin modes beating."""
    t = T(dur)
    g = R(seed)
    x = np.zeros(len(t))
    for ratio, tau, a in RING:
        f = f0 * ratio
        if f > 19000:
            continue
        for d in (-0.6, 0.55):
            x += 0.5 * a * np.sin(TAU * (f + d * ratio) * t + g.uniform(0, TAU)) * np.exp(-t / (tau * decay))
    x *= 1 - np.exp(-t / 0.0004)
    x += hp(g.standard_normal(len(t)), 4500) * np.exp(-t / 0.0015) * strike
    return x * amp


def tick(seed, tock=False):
    t = T(0.12)
    g = R(seed)
    fs = [2500, 3900, 5600] if tock else [3100, 4700, 6900]
    x = sum(np.sin(TAU * f * t + g.uniform(0, TAU)) * np.exp(-t / d) for f, d in zip(fs, [0.016, 0.011, 0.007]))
    x += np.sin(TAU * 900 * t) * np.exp(-t / 0.01) * 0.5
    x += hp(g.standard_normal(len(t)), 2000) * np.exp(-t / 0.0015) * 0.6
    return x * (1 - np.exp(-t / 0.0003))


def file_stroke(dur, seed):
    t = T(dur)
    g = R(seed)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4
    teeth = (0.5 + 0.5 * np.sin(phase(np.full(len(t), 52.0) + 30 * t / dur))) ** 3
    nz = bp(g.standard_normal(len(t)), 2600, 9500)
    x = nz * e * (0.35 + 0.65 * teeth) * 0.5
    x += ring(1320, dur, seed + 5, amp=0.025, decay=0.15, strike=0) * e
    return x


def pad_tone(freqs, dur, seed, att, rel, amp=1.0):
    t = T(dur)
    g = R(seed)
    x = np.zeros(len(t))
    for f in freqs:
        for c in (-4, 4):
            x += np.sin(TAU * f * 2 ** (c / 1200) * t + g.uniform(0, TAU))
    return x / (2 * len(freqs)) * env_ar(t, att, rel, dur) * amp


def shimmer(dur, seed):
    t = T(dur)
    g = R(seed)
    x = np.zeros((len(t), 2))
    for f in [1174.66, 1760.0, 2637.02, 3520.0]:
        am = 0.5 + 0.5 * np.sin(TAU * g.uniform(0.25, 0.7) * t + g.uniform(0, TAU))
        tone = np.sin(TAU * f * t + g.uniform(0, TAU)) * am / f * 1174.66
        x += pan2(tone * 0.25, g.uniform(-0.5, 0.5))
    air = bp(g.standard_normal(len(t)), 4500, 12000) * 0.5
    sweep = np.linspace(-0.75, 0.75, len(t))
    a = (np.clip(sweep, -1, 1) + 1) * np.pi / 4
    x += np.stack([air * np.cos(a), air * np.sin(a)], axis=1) * np.sin(np.pi * t / dur)[:, None] ** 2
    return x * env_ar(t, 0.8, 1.2, dur)[:, None]


def shepard(dur, seed, base=40.0, octs=8, rate=0.28, accel=0.035):
    t = T(dur)
    g = R(seed)
    x = np.zeros(len(t))
    for k in range(octs):
        pos = (k + rate * t + accel * t * t) % octs
        f = base * 2**pos
        amp = 0.5 - 0.5 * np.cos(TAU * pos / octs)
        x += amp * (np.sin(phase(f) + g.uniform(0, TAU)) + 0.15 * np.sin(2 * phase(f)))
    return x / octs * 2.5


def whoosh(dur, seed, up=True):
    t = T(dur)
    g = R(seed)
    nz = g.standard_normal(len(t))
    fc = np.linspace(300, 5000, len(t)) if up else np.linspace(5000, 300, len(t))
    y = tv_lp(nz, fc, q=2.0, stages=1)
    e = (t / dur) ** 2.5 if up else (1 - t / dur) ** 2
    return y * e


def resonant_hit(seed, freqs, decays, amp=1.0, noise=0.5, dur=0.25):
    t = T(dur)
    g = R(seed)
    x = sum(np.sin(TAU * f * t + g.uniform(0, TAU)) * np.exp(-t / d) for f, d in zip(freqs, decays))
    x += hp(g.standard_normal(len(t)), 1500) * np.exp(-t / 0.0012) * noise
    return x * (1 - np.exp(-t / 0.0003)) * amp


def key_turn(seed):
    g = R(seed)
    out = np.zeros(int(1.0 * SR))
    # key slides in: grainy scrape
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    grain = (0.4 + 0.6 * np.abs(slow_noise(n, 140, seed))) * np.sin(np.pi * t / 0.3) ** 1.2
    out[:n] += bp(g.standard_normal(n), 1800, 7500) * grain * 0.22
    for at, a, fr in [(0.36, 0.9, [2300, 3700, 5200]), (0.48, 0.6, [2500, 3900, 5600])]:
        h = resonant_hit(seed + int(at * 100), fr, [0.012, 0.009, 0.006], amp=a)
        i = int(at * SR)
        out[i : i + len(h)] += h
    # the bolt
    i = int(0.66 * SR)
    clunk = boom(0.3, 190, 120, 0.035, seed + 7, punch=0.3) * 0.7
    clunk += resonant_hit(seed + 8, [850, 1450, 2600], [0.06, 0.045, 0.03], amp=0.8, dur=0.3)
    out[i : i + len(clunk)] += clunk
    return out


def shutter_roll(t0, t1, seed):
    g = R(seed)
    dur = t1 - t0
    total = dur + 0.8
    t = T(total)
    u = np.clip(t / dur, 0, 1)
    v = 0.86 * (np.pi / 2) * np.sin(np.pi * u) + 0.14
    v = np.where(t <= dur, v / v.max(), 0)
    out = np.zeros((len(t), 2))
    # continuous rumble + roller/motor whine
    rum = lp(g.standard_normal(len(t)), 320) * v * 0.9
    whine = sum(np.sin(k * phase(92 + 28 * v)) / k for k in range(1, 6)) * v * 0.05
    out += pan2(rum + whine, 0.0)
    # slat clacks
    rate = 7 + 24 * v
    ph = np.cumsum(rate) / SR
    idx = np.nonzero(np.diff(np.floor(ph)) > 0)[0]
    fr = [180, 410, 960, 2200, 3600]
    for i in idx:
        if t[i] > dur:
            break
        a = (0.4 + 0.6 * g.random()) * v[i] ** 0.7
        f_j = [f * g.uniform(0.93, 1.07) for f in fr]
        h = resonant_hit(int(i), f_j, [0.06, 0.045, 0.03, 0.018, 0.01], amp=a * 0.5, noise=0.7, dur=0.18)
        j = min(len(t), i + len(h))
        out[i:j] += pan2(h[: j - i], g.uniform(-0.55, 0.55))
    # start jolt and the stop into the housing
    for at, a in [(0.0, 0.6), (dur, 1.0)]:
        h = boom(0.4, 120, 70, 0.06, seed + int(at * 10), punch=0.4) * 0.6 * a
        h += resonant_hit(seed + 3 + int(at), [310, 720, 1500, 2900], [0.12, 0.08, 0.05, 0.03], amp=0.7 * a, dur=0.4)
        i = int(at * SR)
        j = min(len(t), i + len(h))
        out[i:j] += pan2(h[: j - i], 0.0)
    return out


FORMANTS = [(650, 80, 1.0), (1080, 90, 0.5), (2650, 120, 0.22), (3500, 130, 0.1)]


def choir_voice(freq, dur, seed, att=1.2, rel=2.0):
    t = T(dur)
    g = R(seed)
    src = np.zeros(len(t))
    vib = np.clip((t - 0.6) / 1.5, 0, 1)
    for v in range(3):
        c = (v - 1) * 7 + g.uniform(-2, 2)
        f = freq * 2 ** (c / 1200) * (1 + 0.005 * vib * np.sin(TAU * g.uniform(4.8, 5.6) * t + g.uniform(0, TAU)))
        f = f * (1 + 0.002 * slow_noise(len(t), 0.8, seed + v))
        src += saw(phase(f) + g.uniform(0, TAU))
    src /= 3
    src += bp(g.standard_normal(len(t)), 500, 3000) * 0.04  # breath
    y = sum(a * peak(src, f, f / bw) for f, bw, a in FORMANTS)
    return lp(y, 4200) * env_ar(t, att, rel, dur)


def bell(freqs, dur, seed):
    t = T(dur)
    g = R(seed)
    x = np.zeros(len(t))
    for f in freqs:
        for r, a, d in [(1.0, 1.0, 2.6), (2.0, 0.35, 1.4), (2.76, 0.22, 0.9), (5.4, 0.08, 0.4)]:
            x += a * np.sin(TAU * f * r * t + g.uniform(0, TAU)) * np.exp(-t / d)
    return x / len(freqs) * (1 - np.exp(-t / 0.012))


def sparkle_pings(t0, t1, seed, n=110, crescendo=2.2):
    g = R(seed)
    out = np.zeros((int((t1 - t0 + 1.0) * SR), 2))
    for _ in range(n):
        at = (t1 - t0) * g.random() ** (1 / crescendo)
        f = g.uniform(2400, 7200)
        d = g.uniform(0.05, 0.16)
        tt = T(d * 5)
        p = np.sin(TAU * f * tt) * np.exp(-tt / d) * (1 - np.exp(-tt / 0.002)) * g.uniform(0.2, 1.0)
        i = int(at * SR)
        j = min(len(out), i + len(p))
        out[i:j] += pan2(p[: j - i], g.uniform(-0.8, 0.8))
    return out


# ============================================================================= the score
def build():
    D2, A1, A2, D3, F3, Fs3, E3, Bb2, A3, D1 = 73.42, 55.0, 110.0, 146.83, 174.61, 185.0, 164.81, 116.54, 220.0, 36.71
    slip, impact = C["slip"], C["impact"]

    # ---------------------------------------------------------------- S1 – S4 (section A, cut at the slip)
    sub = drone_sub(slip + 0.1, 101)
    e = np.clip(T(slip + 0.1) / 2.6, 0, 1) ** 1.5
    lvl = np.interp(T(slip + 0.1), [0, 6, 13, 14, 20, 27.1], [0.6, 0.75, 1.0, 1.2, 0.75, 0.85])
    add("music", "A", 0.0, sub * (e * lvl)[:, None], 0.2)
    for i, hb in enumerate(C["heartbeats1"]):
        add("heartbeat", "A", hb, heartbeat(seed=200 + i), 0.5)
    # a gold mote glints
    add("sfx", "A", C["moteGlint"], verb(ring(2640, 1.4, 300, amp=0.25, decay=0.35, strike=0.05), "plate", wet=0.6, pan=0.15), 0.35)

    # S2: the cave
    g = R(400)
    for k, at in enumerate(np.sort(g.uniform(C["dripsDistant"][0], C["dripsDistant"][1], 7))):
        d = drip(410 + k, f0=g.uniform(900, 1600), f1=g.uniform(2200, 3400), tau=g.uniform(0.015, 0.03))
        add("sfx", "A", at, verb(d, "cave", wet=0.9, dry=0.18, pan=g.uniform(-0.7, 0.7)), 0.12)
    add("sfx", "A", C["dropDetach"], verb(drip(430, 2600, 3200, 0.008), "cave", wet=0.5, dry=0.4), 0.05)
    main = drip(440, f0=950, f1=2500, tau=0.03, splash=0.35)
    add("sfx", "A", C["dropImpact"], verb(main, "cave", wet=0.8, dry=1.0, pan=0.05), 0.42)
    add("sfx", "A", 6.3, fire(6.9, 450, rate=10, roar=0.12, crack=0.5) * env_ar(T(6.9), 1.5, 0.6, 6.9)[:, None], 0.18)
    vein = verb(ring(1760, 2.5, 460, amp=0.12, decay=0.5, strike=0.0), "cave", wet=0.7, pan=0.3)
    add("sfx", "A", C["veinReveal"], vein, 0.25)

    # low bowed strings (cello-like), more presence since there is no voice
    def note(f, t0, t1, amp, pan, seed, att=1.6, rel=1.4):
        add("music", "A", t0, bowed(f, t1 - t0 + 0.2, seed, att=att, rel=rel), amp, pan)

    note(D2, 6.3, slip, 0.30, -0.15, 500, att=2.4)
    note(A2, 7.6, slip, 0.20, 0.2, 501, att=2.2)
    note(F3, 9.3, 14.2, 0.14, 0.35, 502, att=1.8, rel=1.2)
    note(Bb2, 12.9, 14.15, 0.18, -0.3, 503, att=0.9, rel=0.25)  # tension into the pour
    note(D3, 13.0, 20.6, 0.2, -0.35, 504, att=1.0, rel=1.5)
    note(A3, 14.0, 20.4, 0.12, 0.4, 505, att=0.6, rel=1.6)
    note(F3, 20.0, 24.3, 0.1, 0.35, 506, att=1.5, rel=1.2)
    note(E3, 24.0, slip, 0.1, 0.3, 507, att=1.4)
    # crescendo before the pour
    add("music", "A", 12.9, whoosh(1.1, 510) * 0.4, 0.5)
    # slow burn: the bed grows from a whisper to the pour, then settles for the workshop
    auto = np.interp(np.arange(N) / SR, [0, 6, 9.4, 12.9, 14, 19.5, 20.5, 27], [0.5, 0.56, 0.72, 0.95, 1.0, 1.0, 0.72, 0.8])
    BUS[("music", "A")] *= auto[:, None]

    # S3: fire, braam at the pour
    fz = fire(7.6, 520, rate=30, roar=0.35, crack=1.1)
    fz *= env_ar(T(7.6), 0.6, 1.2, 7.6)[:, None]
    add("sfx", "A", 12.8, fz, 0.42)
    br = braam(6.0, 530)
    add("hits", "A", C["pourStart"], verb(br, "big", wet=0.35, dry=1.0), 0.62)
    add("hits", "A", C["pourStart"], boom(3.0, 58, 30, 1.0, 531), 0.3)
    pour_d = C["pourEnd"] - C["pourStart"]
    tp = T(pour_d + 0.5)
    hiss = bp(R(540).standard_normal(len(tp)), 2800, 9000) * (0.6 + 0.4 * slow_noise(len(tp), 9, 541))
    glug = bp(R(542).standard_normal(len(tp)), 70, 320) * (0.5 + 0.5 * np.sin(TAU * 5.5 * tp)) * 1.5
    add("sfx", "A", C["pourStart"] + 0.1, verb((hiss * 0.25 + glug * 0.5) * env_ar(tp, 0.4, 0.8, pour_d + 0.5), "hall", wet=0.25), 0.4, 0.1)

    # S4: clock ticks on the beat (60 bpm), file strokes between them
    for k, at in enumerate(C["ticks"]):
        add("sfx", "A", at, verb(tick(600 + k, tock=k % 2 == 1), "room", wet=0.3, pan=-0.35), 0.3)
    for k, at in enumerate(C["fileStrokes"]):
        add("sfx", "A", at, verb(file_stroke(C["fileStrokeLen"], 650 + k), "room", wet=0.2, pan=0.1), 0.38)
    # low plucked pulse with the clock: the score's tempo
    for k, at in enumerate([20.0, 22.0, 24.0, 26.0]):
        tt = T(1.6)
        pl = lp(saw(TAU * (D2 if k % 2 == 0 else A1) * tt), 600) * np.exp(-tt / 0.45) * (1 - np.exp(-tt / 0.004))
        add("music", "A", at, verb(pl, "hall", wet=0.3), 0.16)

    # ---------------------------------------------------------------- S5: the drop (section B, after the silence)
    ting = verb(ring(1320, 6.5, 700, amp=1.0, decay=1.0, strike=0.5), "plate", wet=0.55, dry=1.0)
    add("sfx", "B", impact, ting, 0.46)
    add("sfx", "B", C["bounceLand"], verb(ring(1320, 3.0, 701, amp=0.45, decay=0.55, strike=0.4), "plate", wet=0.45), 0.5, 0.05)
    # Euler's-disk wobble: faster and faster contacts, then a sudden stop
    t0, t1 = C["bounceLand"] + 0.05, C["settle"]
    dur = t1 - t0
    tt = T(dur)
    u = tt / dur
    rate = 9 + 70 * u**2.2
    ph = np.cumsum(rate) / SR
    hits = np.nonzero(np.diff(np.floor(ph)) > 0)[0]
    rattle = np.zeros(len(tt) + int(0.3 * SR))
    for i in hits:
        a = 0.16 * (1 - u[i]) ** 0.35 * (0.7 + 0.3 * np.sin(i))
        r = ring(1320, 0.12, 710 + int(i) % 97, amp=a, decay=0.03, strike=0.25)
        rattle[i : i + len(r)] += r
    rattle[: len(tt)] += bp(R(720).standard_normal(len(tt)), 180, 900) * 0.05 * (1 - u) * (0.5 + 0.5 * np.sin(TAU * np.cumsum(rate) / SR))
    add("sfx", "B", t0, verb(rattle, "plate", wet=0.35), 0.55)
    add("sfx", "B", t1, verb(ring(1320, 1.2, 730, amp=0.06, decay=0.2, strike=0.2), "plate", wet=0.4), 0.5)
    add("heartbeat", "B", C["heartbeat5"], heartbeat(seed=740, deep=0.92), 0.85)
    sw0, sw1 = C["sweep"]
    add("sfx", "B", sw0, shimmer(sw1 - sw0 + 0.6, 750), 0.22)
    add("music", "B", sw0 - 0.6, pad_tone([D2, A2, D3], 36.0 - sw0 + 0.6, 760, att=1.6, rel=0.6), 0.22)

    # ---------------------------------------------------------------- S6: crescendo (section C, cut at the blackout)
    s6 = 36.0
    bo = C["blackout"][0]
    d6 = bo - s6
    tt = T(d6 + 0.1)
    rise = (tt / d6) ** 1.6
    add("music", "C", s6, shepard(d6 + 0.1, 800) * (0.25 + 0.75 * rise), 0.32)
    # pulsing low strings, accelerating
    bpm = 100 + 70 * (tt / d6) ** 1.3
    rate = bpm / 60 * 2
    pp = np.cumsum(rate) / SR
    tin = (pp % 1.0) / rate
    gate = 0.22 + 0.78 * np.exp(-tin / 0.1) * (1 - np.exp(-tin / 0.005))
    strings = (bowed(D2, d6 + 0.1, 810, att=0.3, rel=0.05) + 0.8 * bowed(A2, d6 + 0.1, 811, att=0.3, rel=0.05) + 0.5 * bowed(D3, d6 + 0.1, 812, att=0.3, rel=0.05))
    add("music", "C", s6, strings * gate * (0.5 + 0.5 * rise), 0.42)
    # faster heartbeat
    at = s6 + 0.15
    k = 0
    while at < bo - 0.3:
        add("heartbeat", "C", at, heartbeat(seed=830 + k, gap=0.24), 0.55 + 0.35 * (at - s6) / d6)
        at += 0.82 + (0.4 - 0.82) * ((at - s6) / d6)
        k += 1
    # every cut lands on a small hit, with a rising whoosh into it
    at = s6
    prev = 1.0
    for k, shot in enumerate(C["s6Shots"]):
        h = boom(0.6, 80, 42, 0.16, 850 + k, punch=0.5) * 0.7
        h = np.concatenate([h, np.zeros(int(0.5 * SR))])
        h += np.pad(ring(1320 * (1 + 0.06 * k), 0.4, 860 + k, amp=0.05, decay=0.2), (0, len(h) - int(0.4 * SR)))
        add("hits", "C", at, verb(h, "hall", wet=0.3), 0.35 + 0.35 * k / 8)
        wl = min(0.35, 0.7 * prev)
        add("sfx", "C", at - wl, whoosh(wl, 870 + k), 0.1 + 0.12 * k / 8)
        prev = shot["dur"]
        at += shot["dur"]

    # ---------------------------------------------------------------- S7 – S8 (section D)
    add("sfx", "D", C["keyTurn"], verb(key_turn(900), "room", wet=0.22), 0.5)
    s0, s1 = C["shutter"]
    add("sfx", "D", s0, verb(shutter_roll(s0, s1, 910), "street", wet=0.3), 0.42)
    night = bp(R(920).standard_normal(int(8 * SR)), 60, 500) * env_ar(T(8), 1.5, 1.5, 8)
    add("sfx", "D", 45.0, night, 0.04)
    fh = C["finalHit"]
    # reverse swell into the hit
    sw = whoosh(1.2, 930) + 0.5 * bp(R(931).standard_normal(int(1.2 * SR)), 400, 6000) * (T(1.2) / 1.2) ** 3
    add("hits", "D", fh - 1.2, sw, 0.35)
    add("hits", "D", fh, verb(boom(4.0, 62, 28, 1.7, 940, punch=0.8), "big", wet=0.3), 0.6)
    # deep choir-like pad: D minor, resolving to D major for the title
    choir = [(D2, 0.32, -0.25), (A2, 0.26, 0.25), (D3, 0.22, -0.1), (A3, 0.12, 0.3)]
    for k, (f, a, p) in enumerate(choir):
        add("music", "D", fh, verb(choir_voice(f, 10.8, 950 + k, att=0.25, rel=2.6), "big", wet=0.45, pan=p), a)
    add("music", "D", fh, verb(choir_voice(F3, 4.6, 960, att=0.3, rel=1.3), "big", wet=0.45, pan=0.15), 0.16)
    add("music", "D", 51.9, verb(choir_voice(Fs3, 6.9, 961, att=1.3, rel=2.6), "big", wet=0.45, pan=0.15), 0.16)
    add("music", "D", 52.6, verb(choir_voice(D3 * 2, 6.2, 962, att=1.8, rel=2.6), "big", wet=0.5, pan=-0.3), 0.07)
    add("music", "D", fh, pad_tone([D1, D2], 10.8, 965, att=0.05, rel=3.0), 0.35)

    # title: particles converge, the name blooms, a light sweep
    add("sfx", "D", TC["convergeStart"], verb(sparkle_pings(TC["convergeStart"], TC["nameSolid"], 970), "plate", wet=0.5), 0.07)
    add("music", "D", TC["nameSolid"], verb(bell([587.33, 739.99, 880.0, 1174.66], 4.0, 980), "hall", wet=0.45), 0.13)
    add("sfx", "D", TC["sweepStart"], shimmer(TC["sweepEnd"] - TC["sweepStart"] + 0.5, 990), 0.16)
    add("heartbeat", "D", C["lastHeartbeat"], heartbeat(seed=995, deep=0.95), 0.72)


def music_from_file():
    for ext in ("wav", "mp3", "flac", "ogg", "m4a", "aac"):
        p = ROOT / "assets" / "audio" / f"music.{ext}"
        if p.exists():
            break
    else:
        return None
    with tempfile.TemporaryDirectory() as td:
        wav = Path(td) / "m.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p), "-ac", "2", "-ar", str(SR), "-t", str(DUR), str(wav)], check=True)
        x, sr = sf.read(wav, always_2d=True)
    m = np.zeros((N, 2))
    m[: min(N, len(x))] = x[:N]
    # the planned silences and the scene-5 drop stay clear of the licensed track; the hit brings it back
    t = np.arange(N) / SR
    g = np.ones(N)
    g[(t >= C["slip"]) & (t < 36.0)] = 0
    g[(t >= C["blackout"][0]) & (t < C["finalHit"] - 0.05)] = 0
    g = uniform_filter1d(g, int(0.03 * SR))
    g[(t >= C["slip"]) & (t < 36.0)] = 0
    g[(t >= C["blackout"][0]) & (t < C["blackout"][1])] = 0
    g *= np.interp(t, [0, 57.0, DUR], [1, 1, 0])
    # match its loudness to roughly where the synthesised score sits
    meter = pyln.Meter(SR)
    l = meter.integrated_loudness(m)
    if np.isfinite(l):
        m *= 10 ** ((-18 - l) / 20)
    print(f"  licensed music: {p.relative_to(ROOT)}")
    return m * g[:, None]


def true_peak(x):
    up = signal.resample_poly(x, 4, 1, axis=0)
    return float(np.max(np.abs(up)))


def limiter(x, ceil_lin, look=0.005, smooth=0.05):
    up = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(axis=1)
    pk = up[: len(x) * 4].reshape(-1, 4).max(axis=1)
    pk = np.maximum(pk, np.abs(x).max(axis=1))
    g = np.minimum(1.0, ceil_lin / np.maximum(pk, 1e-9))
    L = int(look * SR)
    g = minimum_filter1d(g, size=2 * L + 1, mode="nearest")
    g = uniform_filter1d(g, size=2 * L + 1, mode="nearest")
    S = int(smooth * SR)
    g2 = minimum_filter1d(g, size=2 * S + 1, mode="nearest")
    g = np.minimum(g, uniform_filter1d(g2, size=2 * S + 1, mode="nearest"))
    return x * g[:, None]


def enforce_silence(x):
    for a, b in SILENCES:
        x[int(round(a * SR)) : int(round(b * SR))] = 0
    return x


def main():
    print(f"Sound engine: {DUR:.1f} s at {SR} Hz")
    build()
    stems = {}
    for s in STEMS:
        x = np.zeros((N, 2))
        for k, cut in SECTIONS.items():
            b = BUS[(s, k)]
            x += hard_cut(b, cut) if cut is not None else b
        stems[s] = x
    lic = music_from_file()
    if lic is not None:
        stems["music"] = lic
    else:
        print("  music: synthesised score (drop assets/audio/music.wav or .mp3 to replace it)")
    for s in STEMS:
        stems[s] *= 10 ** (A["stems"][s] / 20)
    # final fade on the held frame
    tail = np.interp(np.arange(N) / SR, [0, DUR - 0.3, DUR], [1, 1, 0])[:, None]
    for s in STEMS:
        stems[s] = enforce_silence(stems[s] * tail)

    mix = sum(stems.values())
    meter = pyln.Meter(SR)
    target = A["targetLufs"]
    ceil_lin = 10 ** (A["truePeakCeiling"] / 20)
    gain = 10 ** ((target - meter.integrated_loudness(mix)) / 20)
    out = mix * gain
    for _ in range(6):
        lim = limiter(out, ceil_lin * 0.985)
        lufs = meter.integrated_loudness(lim)
        if abs(lufs - target) < 0.1:
            break
        out *= 10 ** ((target - lufs) / 20)
    out = enforce_silence(lim)
    tp = 20 * np.log10(true_peak(out))
    lufs = meter.integrated_loudness(out)

    od = ROOT / "out" / "audio"
    (od / "stems").mkdir(parents=True, exist_ok=True)
    for s in STEMS:
        sf.write(od / "stems" / f"{s}.wav", np.clip(stems[s] * gain, -1, 1), SR, subtype="PCM_24")
    sf.write(od / "mix.wav", out, SR, subtype="PCM_24")
    sil = [float(np.abs(out[int(a * SR) : int(b * SR)]).max()) for a, b in SILENCES]
    print(f"  mix: {len(out)} samples ({len(out) / SR:.3f} s), {lufs:.2f} LUFS, true peak {tp:.2f} dBTP")
    print(f"  planned silences max |x|: {sil}")
    print(f"  wrote {od.relative_to(ROOT)}/mix.wav and stems/")
    if len(out) != N:
        sys.exit("length mismatch")


if __name__ == "__main__":
    main()
