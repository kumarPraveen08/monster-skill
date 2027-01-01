// The fast engine never draws 3D (those scenes use the browser), so its build swaps the
// 3D modules for this one and leaves three.js out.
const Nothing = () => null;
export const CameraRig = Nothing;
export const Stage = Nothing;
export const Box = Nothing;
export const Model3DLayer = Nothing;
export const MapGlobe = Nothing;
export const globeCamera = () => null;
