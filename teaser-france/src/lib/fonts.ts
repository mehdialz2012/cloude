import {continueRender, delayRender, staticFile} from 'remotion';

const FACES = [
  {weight: '100', file: 'Vazirmatn-Thin.woff2'},
  {weight: '200', file: 'Vazirmatn-ExtraLight.woff2'},
  {weight: '300', file: 'Vazirmatn-Light.woff2'},
  {weight: '400', file: 'Vazirmatn-Regular.woff2'},
];

let promise: Promise<void> | null = null;

/** Loads the locally bundled Vazirmatn faces once; blocks rendering until ready. */
export const loadFonts = (): Promise<void> => {
  if (promise) return promise;
  if (typeof document === 'undefined') return Promise.resolve();
  const handle = delayRender('Loading Vazirmatn');
  promise = Promise.all(
    FACES.map(async ({weight, file}) => {
      const face = new FontFace('Vazirmatn', `url(${staticFile(`fonts/${file}`)}) format('woff2')`, {weight});
      await face.load();
      document.fonts.add(face);
    }),
  )
    .then(() => document.fonts.ready)
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error(e);
      continueRender(handle);
    });
  return promise;
};

export const FONT_STACK = "'Vazirmatn', 'Tahoma', sans-serif";
