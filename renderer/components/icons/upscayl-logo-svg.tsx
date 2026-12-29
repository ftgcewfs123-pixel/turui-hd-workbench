import React from "react";

/**
 * Original mark for 图锐高清工作台: a blue rounded tile with corner
 * brackets and an upward chevron. Not derived from the Upscayl logo.
 */
const UpscaylSVGLogo = ({ ...rest }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      <rect width="64" height="64" rx="16" fill="#1D4ED8" />
      <rect x="5" y="5" width="54" height="54" rx="13" fill="#3B82F6" />
      <path
        d="M20 26V20H26"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44 26V20H38"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 38V44H26"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44 38V44H38"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M32 27.5L40.5 39.5H23.5L32 27.5Z" fill="white" />
    </svg>
  );
};

export default UpscaylSVGLogo;
