import { IField, IParamGrid, IPoint, IPointSize, IPointLatLon } from './map.types'
import {
  MIN_WIDTH_WRAPER,
  MIN_HEIGHT_WRAPER,
  DEFAULT_OFFSET_WIDTH,
  DEFAULT_OFFSET_HEIGHT
} from './constans'
import { STEP } from './constans'

export function pointEpsg3395ToLatLon(point: IPoint): IPointLatLon {
  const { x, y, angle } = point
  const lat: number = (x / 6378137.0) * (180.0 / Math.PI)
  const lon: number = (2.0 * Math.atan(Math.exp(y / 6378137.0)) - Math.PI / 2.0) * (180.0 / Math.PI)
  return {
    latitude: lat,
    longitude: lon,
    angle
  }
}
export function convertFieldData(fields: number[][][]): IField[] {
  return fields
    .map((field: number[][]) =>
      field.map((point: number[]) => {
        return { x: point[0], y: point[1] }
      })
    )
    .filter((field) => field.length)
}

export function convertComplitedPoints(line: number[][]): IField {
  return line.map((point: number[]) => {
    return { x: point[0], y: point[1], angle: point[2] }
  })
}

export function epsg3395ToLatLon(point: IPoint): number[] {
  const { x, y } = point
  const lat: number = (x / 6378137.0) * (180.0 / Math.PI)
  const lon: number = (2.0 * Math.atan(Math.exp(y / 6378137.0)) - Math.PI / 2.0) * (180.0 / Math.PI)
  return [lat, lon]
}

export function measure(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R: number = 6378.137 // Radius of earth in KM
  const dLat: number = (lat2 * Math.PI) / 180 - (lat1 * Math.PI) / 180
  const dLon: number = (lon2 * Math.PI) / 180 - (lon1 * Math.PI) / 180
  const a: number =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c: number = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  const d: number = R * c
  return d * 1000 // meters
}

export function epsg3395ToLatLonArray(poits: IField): number[][] {
  return poits.map((point: IPoint) => {
    return epsg3395ToLatLon(point)
  })
}

export function getPolylineGoons(field: IField): number[][] {
  const latLon: number[][] = epsg3395ToLatLonArray(field)
  if (latLon) {
    return latLon
  } else {
    return []
  }
}
export function getPolylineCoord(field: IField): number[][] {
  const latLon: number[][] = epsg3395ToLatLonArray(field)
  if (latLon) {
    latLon.push(latLon[0])
    return latLon
  } else {
    return []
  }
}
export function getPointSize(center: IPointLatLon, width: number): IPointSize {
  const pointerWidth: number =
    (0.0005 /
      measure(center.latitude, center.longitude, center.latitude, center.longitude + 0.0005)) *
    width
  const pointerHeight: number =
    ((0.0005 /
      measure(center.latitude, center.longitude, center.latitude + 0.0005, center.longitude)) *
      width) /
    2
  return { pointerWidth, pointerHeight }
}
export function getPointBounds(center: IPointLatLon, width): number[][] {
  const { pointerWidth, pointerHeight }: IPointSize = getPointSize(center, width)
  return [
    [center.latitude + pointerHeight / 2, center.longitude + pointerWidth / 2],
    [center.latitude - pointerHeight / 2, center.longitude - pointerWidth / 2]
  ]
}
export function getParamGrid(fields: IField[], point: IPoint, width: number): IParamGrid {
  const extremePoints: IPoint[] = getAllExtremePoints({ fieldsArray: fields, point })
  const minLat: number = epsg3395ToLatLon(extremePoints[0])[0]
  const maxLat: number = epsg3395ToLatLon(extremePoints[1])[0]
  const minLon: number = epsg3395ToLatLon(extremePoints[2])[1]
  const maxLon: number = epsg3395ToLatLon(extremePoints[1])[1]
  const stepLon: number =
    ((maxLon - minLon) / measure((minLat + maxLat) / 2, minLon, (minLat + maxLat) / 2, maxLon)) *
    width
  const stepLat: number =
    ((maxLat - minLat) / measure(minLat, (minLon + maxLon) / 2, maxLat, (minLon + maxLon) / 2)) *
    width
  return { minLat, maxLat, minLon, maxLon, currentStepLon: stepLon, currentStepLat: stepLat }
}

export function getExtremePoints(pointsArray: number[][]): IPoint[] {
  const xMin: number = Math.min(...pointsArray.map((p: number[]) => p.x))
  const xMax: number = Math.max(...pointsArray.map((p: number[]) => p.x))
  const yMin: number = Math.min(...pointsArray.map((p: number[]) => p.y))
  const yMax: number = Math.max(...pointsArray.map((p: number[]) => p.y))
  return [
    { x: xMin, y: yMax },
    { x: xMax, y: yMax },
    { x: xMax, y: yMin },
    { x: xMin, y: yMin }
  ]
}

export function getFieldsExtremePoints({
  fieldsArray,
  point
}: {
  fieldsArray: IField[] | undefined
  point: IPoint
}): number[][] {
  const allPoints: IPoint[] = []
  fieldsArray?.forEach((field: IField) =>
    getExtremePoints(field).forEach((points: IPoint) => allPoints.push(points))
  )
  if (point.x && point.y) {
    allPoints?.push({ x: point.x, y: point.y })
  }
  return getExtremePoints(allPoints)
}
export function getAllExtremePoints({
  fieldsArray,
  point
}: {
  fieldsArray?: IField[]
  point: IPoint
}): IPoint[] {
  const extremePoints: IField = getFieldsExtremePoints({ fieldsArray, point })
  if (extremePoints[1].x - extremePoints[0].x < MIN_WIDTH_WRAPER + DEFAULT_OFFSET_WIDTH) {
    const offsetWidth: number =
      (MIN_WIDTH_WRAPER + DEFAULT_OFFSET_WIDTH - (extremePoints[1].x - extremePoints[0].x)) / 2
    extremePoints[0].x -= offsetWidth
    extremePoints[1].x += offsetWidth
    extremePoints[2].x -= offsetWidth
    extremePoints[3].x += offsetWidth
  } else {
    extremePoints[0].x -= DEFAULT_OFFSET_WIDTH
    extremePoints[1].x += DEFAULT_OFFSET_WIDTH
    extremePoints[2].x -= DEFAULT_OFFSET_WIDTH
    extremePoints[3].x += DEFAULT_OFFSET_WIDTH
  }
  if (extremePoints[1].y - extremePoints[2].y < MIN_HEIGHT_WRAPER + DEFAULT_OFFSET_HEIGHT) {
    const offsetHeight: number =
      (MIN_HEIGHT_WRAPER + DEFAULT_OFFSET_HEIGHT - (extremePoints[1].y - extremePoints[2].y)) / 2
    extremePoints[0].y += offsetHeight
    extremePoints[1].y += offsetHeight
    extremePoints[2].y -= offsetHeight
    extremePoints[3].y -= offsetHeight
  } else {
    extremePoints[0].y += DEFAULT_OFFSET_HEIGHT
    extremePoints[1].y += DEFAULT_OFFSET_HEIGHT
    extremePoints[2].y -= DEFAULT_OFFSET_HEIGHT
    extremePoints[3].y -= DEFAULT_OFFSET_HEIGHT
  }
  return extremePoints
}
export function changeTransitionMap(value: number): void {
  const elList: NodeListOf<HTMLDivElement> = document.querySelectorAll('.leaflet-rotate-pane')
  const elListAnim: NodeListOf<HTMLDivElement> = document.querySelectorAll('.leaflet-pane-anim')
  const elListArray: HTMLDivElement[] = Array.from(elList)
  const elListAnimArray: HTMLDivElement[] = Array.from(elListAnim)
  elListArray.map((el: HTMLDivElement): void => {
    el.style.transition = `all ${value}s linear`
  })
  elListAnimArray.map((el: HTMLDivElement): void => {
    el.style.transition = `all ${value}s linear`
  })
}
export function getLatLonOperationSection({
  point,
  pointLast,
  pointAngle,
  pointLastAngle
}: {
  point: [number, number]
  pointLast: [number, number]
  pointAngle: number
  pointLastAngle: number
}) {
  const { stepLon, stepLat } = window
  const stepLonValue = stepLon || 0
  const stepLatValue = stepLat || 0
  return [
    [
      point[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * pointAngle),
      point[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * pointAngle)
    ],
    [
      point[0] - (stepLatValue / 2) * Math.sin((Math.PI / 180) * pointAngle),
      point[1] + (stepLonValue / 2) * Math.cos((Math.PI / 180) * pointAngle)
    ],
    [
      pointLast[0] - (stepLatValue / 2) * Math.sin((Math.PI / 180) * pointLastAngle),
      pointLast[1] + (stepLonValue / 2) * Math.cos((Math.PI / 180) * pointLastAngle)
    ],
    [
      pointLast[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * pointLastAngle),
      pointLast[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * pointLastAngle)
    ],
    [
      point[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * pointAngle),
      point[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * pointAngle)
    ]
  ]
}
// export function getSizeMap(extrimPoints: IBordersItem[]): ISizeWarper {
//   console.log(extrimPoints[1].x - extrimPoints[0].x)
//   return {
//     wigth: (extrimPoints[1].x - extrimPoints[0].x) * ALFA,
//     height: (extrimPoints[1].y - extrimPoints[2].y) * ALFA
//   }
// }

// export function getTranslateTrackMapWraper(
//   x: number,
//   y: number,
//   angle: number,
//   zoom: number,
//   windowWidth: number,
//   windowHeight: number,
//   extrimPoints: IBordersItem[]
// ): { translateX: number; translateY: number } {
//   const xRes =
//     -(x - extrimPoints[0].x + GRID_STEP) * ALFA * zoom -
//     ((extrimPoints[1].x - extrimPoints[0].x) * ALFA -
//       (extrimPoints[1].x - extrimPoints[0].x) * ALFA * zoom) /
//       2 +
//     windowWidth / 2
//   const yRes =
//     -(y - extrimPoints[3].y + GRID_STEP / 4) * ALFA * zoom -
//     ((extrimPoints[0].y - extrimPoints[3].y) * ALFA -
//       (extrimPoints[0].y - extrimPoints[3].y) * ALFA * zoom) /
//       2 +
//     windowHeight / 2
//   const x0 = (x - (extrimPoints[1].x - extrimPoints[0].x) * ALFA) / 2
//   const y0 = (y - (extrimPoints[0].y - extrimPoints[3].y) * ALFA) / 2
//   console.log('current', xRes, yRes)
//   console.log(
//     'new',
//     x0 + (xRes - x0) * Math.cos(-angle) - (yRes - y0) * Math.sin(-angle),
//     y0 + (xRes - x0) * Math.sin(-angle) - (yRes - y0) * Math.cos(-angle)
//   )
//   return {
//     translateX: xRes,
//     translateY: yRes
//   }
// }
//
// export function getTranslatePointer(
//   mapX: number,
//   mapY: number,
//   x: number,
//   y: number,
//   zoom: number,
//   extrimPoints: IBordersItem[]
// ): { translateXPointer: number; translateYPointer: number } {
//   return {
//     translateXPointer:
//       mapX +
//       (x - extrimPoints[0].x - GRID_STEP) * ALFA * zoom +
//       ((extrimPoints[1].x - extrimPoints[0].x) * ALFA -
//         (extrimPoints[1].x - extrimPoints[0].x) * ALFA * zoom) /
//         2 -
//       (GRID_STEP * ALFA - GRID_STEP * ALFA * zoom),
//     translateYPointer:
//       mapY +
//       (y - extrimPoints[3].y - GRID_STEP / 4) * ALFA * zoom +
//       ((extrimPoints[1].y - extrimPoints[3].y) * ALFA -
//         (extrimPoints[1].y - extrimPoints[3].y) * ALFA * zoom) /
//         2 -
//       ((GRID_STEP / 4) * ALFA - (GRID_STEP / 4) * ALFA * zoom)
//   }
// }
