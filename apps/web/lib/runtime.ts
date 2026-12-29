// Set by the bundled WebKit view. A presentation hint, never a permission.
export const macVersion =
  typeof navigator === "undefined"
    ? undefined
    : /\bOpenMindestroMac\/(\d+(?:\.\d+)*)\b/.exec(navigator.userAgent)?.[1];
