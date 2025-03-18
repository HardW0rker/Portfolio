export interface IPoint {
  x: number
  y: number
  angle?: number
}
export interface IPointLatLon {
  latitude: number
  longitude: number
  angle?: number
}
export interface IField extends Array<IPoint> {}

export interface IPointer {
  x: number
  y: number
  angle: number
}
export interface IPointSize {
  pointerWidth: number
  pointerHeight: number
}
export interface IParamGrid {
  minLat: number
  maxLat: number
  minLon: number
  maxLon: number
  currentStepLon: number
  currentStepLat: number
}
