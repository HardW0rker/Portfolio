import { operationSection } from './mapElements'

export function getPolilineOperationLine(latLonPoint, point, style) {
  let { stepLon, stepLat, L } = window
  return L.polyline(
    [
      [
        latLonPoint[0] + (stepLat / 2) * Math.sin((Math.PI / 180) * point.angle),
        latLonPoint[1] - (stepLon / 2) * Math.cos((Math.PI / 180) * point.angle)
      ],
      [
        latLonPoint[0] - (stepLat / 2) * Math.sin((Math.PI / 180) * point.angle),
        latLonPoint[1] + (stepLon / 2) * Math.cos((Math.PI / 180) * point.angle)
      ]
    ],
    style
  )
}
export function getPolilineOperationSection({
  latLonPoint,
  latLonPointLast,
  point,
  lastPoint,
  style
}) {
  let { stepLon, stepLat, L } = window
  const stepLonValue = stepLon || 0
  const stepLatValue = stepLat || 0
  return L.polyline(
    [
      [
        latLonPoint[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * point.angle),
        latLonPoint[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * point.angle)
      ],
      [
        latLonPoint[0] - (stepLatValue / 2) * Math.sin((Math.PI / 180) * point.angle),
        latLonPoint[1] + (stepLonValue / 2) * Math.cos((Math.PI / 180) * point.angle)
      ],
      [
        latLonPointLast[0] - (stepLatValue / 2) * Math.sin((Math.PI / 180) * lastPoint.angle),
        latLonPointLast[1] + (stepLonValue / 2) * Math.cos((Math.PI / 180) * lastPoint.angle)
      ],
      [
        latLonPointLast[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * lastPoint.angle),
        latLonPointLast[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * lastPoint.angle)
      ],
      [
        latLonPoint[0] + (stepLatValue / 2) * Math.sin((Math.PI / 180) * point.angle),
        latLonPoint[1] - (stepLonValue / 2) * Math.cos((Math.PI / 180) * point.angle)
      ]
    ],
    style
  )
}
