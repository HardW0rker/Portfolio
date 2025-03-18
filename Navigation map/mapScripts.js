import pointerImg from '../../assets/map/pointer'
import emergencyPointerImg from '../../assets/map/emergencyPointer'
import startIcon from '../../assets/map/startIcon.png'
import createSavedMarkIcon from '../../assets/map/marks/createSavedMarkIcon'
import createTemporaryMarkIcon from '../../assets/map/marks/createTemporaryMarkIcon'
import createGroupingVehiclesMarkIcon from '../../assets/map/marks/createGroupingVehiclesMarkIcon'
import { store } from '../../store/store'
import { setZoom } from '../../store/mapParams/index'

import {
  getPolylineCoord,
  getPointBounds,
  getParamGrid,
  changeTransitionMap,
  pointEpsg3395ToLatLon,
  epsg3395ToLatLon,
  getPolylineGoons,
  getLatLonOperationSection
} from './utils'
import {
  activeOperationRecordingStyle,
  addFieldStyle,
  currnetFieldStyle,
  gridStyle,
  mapConfig,
  operationGoonsStyle,
  operationSection,
  otherFieldsStyle
} from './mapElements'
import { getPolilineOperationSection } from './mapFigures'

window.zoom = 24
window.move = false
window.moveTimer = 0

export function changeZoom(value) {
  let { zoom, map } = window

  window.zoom = zoom + value
  map.setZoom(zoom)
  store.dispatch(setZoom(zoom + value))
}
export function changeMove(value) {
  window.move = value
  // changePointerPosition(res)
}

export function transitionMap() {
  changeTransitionMap(0)
  window.move = false
  window.moveTimer = new Date()
}

export function init({ outherFields, currentField, pointer, width }) {
  let { L, zoom } = window
  const pointerLatLon = pointEpsg3395ToLatLon(pointer)
  window.map = L.map('map', mapConfig).setView(
    [pointerLatLon.latitude, pointerLatLon.longitude],
    zoom
  )
  const mapZoom = 25 - Math.log(width) / Math.log(2)
  window.zoom = mapZoom
  store.dispatch(setZoom(mapZoom))
  // L.tileLayer('http://192.168.30.216:8080/tile/{z}/{x}/{y}.png', {
  //   maxZoom: 30
  // }).addTo(map)
  // L.tileLayer('http://{s}.tile.osm.org/{z}/{x}/{y}.png?{foo}', { foo: 'bar', maxZoom: 30 }).addTo(
  //   map
  // )
  window.stepLon = null
  window.stepLat = null
  window.gridGroup = L.featureGroup([]).addTo(window.map)
  window.otherFields = L.featureGroup([]).addTo(window.map)
  window.addField = L.featureGroup([]).addTo(window.map)
  window.activeOperationComplitedPoints = L.featureGroup([]).addTo(window.map)
  window.activeOperationRecordingPoints = L.featureGroup([]).addTo(window.map)
  window.startMarker = null
  window.operationGoons = L.polyline([], operationGoonsStyle).addTo(window.map)
  window.currentField = L.polyline([], currnetFieldStyle).addTo(window.map)
  const field = [...outherFields]
  if (currentField?.length > 0) {
    field.push(...currentField)
  }
  drowGrid(field, pointer, width)
  createIcon(pointer, width, false)
  drowOtherFields(outherFields)
  if (currentField?.length) {
    drowCurrnetField(...currentField)
  }
}
export function drowOtherFields(fields) {
  let { otherFields, L } = window
  if (otherFields) otherFields = L.featureGroup([]).addTo(window.map)
  fields.map((field) => {
    const polyline = L.polyline(getPolylineCoord(field), otherFieldsStyle)
    otherFields.addLayer(polyline)
  })
}

export function drowAddField(field) {
  let { addField } = window
  if (field.length && addField) {
    const latLonArray = getPolylineGoons(field)
    if (latLonArray.length > 2) {
      drowAnimateLineOperation({
        allpoints: latLonArray,
        point: latLonArray[latLonArray.length - 1],
        lastPoint: latLonArray[latLonArray.length - 2],
        time: 0.9,
        steps: 20,
        drowMethod: addField,
        style: addFieldStyle
      })
    }
  }
}

export function clearAddField() {
  let { addField } = window
  if (addField) {
    addField.clearLayers()
  }
}
export function drowActiveOperationRecordingPoints(line) {
  let { activeOperationRecordingPoints } = window
  if (line.length && activeOperationRecordingPoints) {
    const latLonArray = getPolylineGoons(line)
    if (latLonArray.length > 2) {
      drowAnimateLineOperation({
        allpoints: latLonArray,
        point: latLonArray[latLonArray.length - 1],
        lastPoint: latLonArray[latLonArray.length - 2],
        time: 0.9,
        steps: 20,
        drowMethod: activeOperationRecordingPoints,
        style: activeOperationRecordingStyle
      })
    }
  }
}
export function clearActiveOperationRecordingPoints() {
  let { activeOperationRecordingPoints } = window
  if (activeOperationRecordingPoints) {
    activeOperationRecordingPoints.clearLayers()
  }
}

export function drowOperationGoons(goons) {
  let { operationGoons } = window
  operationGoons.setLatLngs(getPolylineGoons(goons))
}

export function clearOperationGoons() {
  let { operationGoons } = window
  if (operationGoons) {
    console.log('gonsClear')
    operationGoons.setLatLngs([])
  }
}

export async function drowAnimateLineOperation({
  allpoints,
  point,
  lastPoint,
  steps,
  time,
  drowMethod,
  style
}) {
  const { L } = window
  let allpointsNoLast = allpoints
  allpointsNoLast.pop()
  const minY = lastPoint[1]
  const maxY = point[1]
  const minX = lastPoint[0]
  const maxX = point[0]
  const stepValueY = (maxY - minY) / steps
  const stepValueX = (maxX - minX) / steps
  const timeStep = time / steps
  let counter = 0
  if (drowMethod) {
    drowMethod.clearLayers()
  }
  const polylineAll = L.polyline([allpointsNoLast], style)
  drowMethod.addLayer(polylineAll)
  const promise = (polyline) =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        polyline.setLatLngs([
          [minX, minY],
          [minX + stepValueX * counter, minY + stepValueY * counter]
        ])
        resolve(1)
      }, timeStep * 1000)
    )
  const polyline = L.polyline([], style)
  drowMethod.addLayer(polyline)

  while (counter < steps) {
    await promise(polyline)
    counter++
  }
}

export async function drowAnimateSectionOperation({
  point,
  pointAngle,
  lastPoint,
  pointLastAngle,
  steps,
  time,
  drowMethod,
  style
}) {
  const { L } = window
  const minY = lastPoint[1]
  const maxY = point[1]
  const minX = lastPoint[0]
  const maxX = point[0]
  const stepValueY = (maxY - minY) / steps
  const stepValueX = (maxX - minX) / steps
  const timeStep = time / steps
  let counter = 0
  const promise = (polyline) =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        const latLonSection = getLatLonOperationSection({
          point: [minX + stepValueX * counter, minY + stepValueY * counter],
          pointLast: [minX, minY],
          pointAngle: pointAngle,
          pointLastAngle: pointLastAngle
        })
        polyline.setLatLngs(latLonSection)
        resolve(1)
      }, timeStep * 1000)
    )
  const polyline = L.polyline([], style)
  drowMethod.addLayer(polyline)

  while (counter < steps) {
    await promise(polyline)
    counter++
  }
  const latLonSection = getLatLonOperationSection({
    point: [maxX, maxY],
    pointLast: [minX, minY],
    pointAngle: pointAngle,
    pointLastAngle: pointLastAngle
  })
  polyline.setLatLngs(latLonSection)
}
export function drowActiveOperation(line) {
  let { activeOperationComplitedPoints } = window
  if (activeOperationComplitedPoints?.getLayers()?.length) {
    if (line.length > 2) {
      const point = line[line.length - 1]
      const lastPoint = line[line.length - 2]
      const latLonPoint = epsg3395ToLatLon(point)
      const latLonPointLast = epsg3395ToLatLon(lastPoint)
      drowAnimateSectionOperation({
        point: latLonPoint,
        pointAngle: point.angle,
        lastPoint: latLonPointLast,
        pointLastAngle: lastPoint.angle,
        time: 0.85,
        style: operationSection,
        drowMethod: activeOperationComplitedPoints,
        steps: 40
      }).then()
    }
  } else {
    line.map((point, index) => {
      const latLonPoint = epsg3395ToLatLon(point)
      let polyline = null
      if (index > 0) {
        const lastPoint = line[index - 1]
        const latLonPointLast = epsg3395ToLatLon(lastPoint)
        polyline = getPolilineOperationSection({
          latLonPoint,
          latLonPointLast,
          point,
          lastPoint,
          style: operationSection
        })
      }
      if (polyline && activeOperationComplitedPoints) {
        activeOperationComplitedPoints.addLayer(polyline)
      }
    })
  }
}
export function clearActiveOperation() {
  let { activeOperationComplitedPoints } = window
  if (activeOperationComplitedPoints) {
    activeOperationComplitedPoints.clearLayers()
  }
}
export function drowCurrnetField(field) {
  let { currentField } = window
  currentField.setLatLngs(getPolylineCoord(field))
}
export function createIcon(pointer, width, isEmergencyStop) {
  let { map, L } = window
  const pointerLatLon = pointEpsg3395ToLatLon(pointer)
  const icon = isEmergencyStop ? emergencyPointerImg : pointerImg
  //фикс размер
  const svgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svgElement.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svgElement.setAttribute('viewBox', '0 0 480 120')
  svgElement.classList.add('pointer')
  svgElement.innerHTML = icon
  const svgElementBounds = getPointBounds(pointerLatLon, width)
  if (window.marker) {
    window.marker.remove()
  }
  window.marker = L.svgOverlay(svgElement, svgElementBounds).addTo(map)
  window.marker._image.style.transformOrigin = 'center'
  window.marker.setBounds(getPointBounds(pointerLatLon, width))
  changePointerPosition(pointer, width)
  // Адаптив
  // marker = L.marker([center.latitude, center.longitude], { icon: new MarkerIcon() }).addTo(map)
  // marker._icon.style.WebkitTransform =
  //   marker._icon.style.WebkitTransform + ' rotate(' + center.angle + 'deg)'
}

function drowGrid(fields, point, width) {
  let { gridGroup, L } = window

  console.log(L.GridLayer)

  const { minLat, maxLat, minLon, maxLon, currentStepLon, currentStepLat } = getParamGrid(
    fields,
    point,
    width
  )
  window.stepLon = currentStepLon
  window.stepLat = currentStepLat
  for (let i = minLon; i <= maxLon; i = i + currentStepLon) {
    const polyline = L.polyline(
      [
        [minLat, i],
        [maxLat, i]
      ],
      gridStyle
    )
    gridGroup.addLayer(polyline)
  }
  for (let i = minLat; i <= maxLat; i = i + currentStepLat) {
    const polyline = L.polyline(
      [
        [i, minLon],
        [i, maxLon]
      ],
      gridStyle
    )
    gridGroup.addLayer(polyline)
  }
}

export function drowStartIcon(point) {
  const { L, map } = window
  const StartIcon = L.Icon.extend({
    options: {
      iconUrl: startIcon,
      iconSize: [72, 72],
      iconAnchor: [36, 36]
    }
  })
  drowStartIconRemove()
  window.startMarker = L.marker(point, { icon: new StartIcon() }).addTo(map)
}
export function drowStartIconRemove() {
  const { startMarker } = window
  if (startMarker) {
    console.log(startMarker)
    startMarker.remove()
  }
}

export function changePointerPosition(point, width) {
  let { marker, move, moveTimer, map } = window
  const pointerLatLon = pointEpsg3395ToLatLon(point)
  const time = window?.intervalTime ? (1 - (window.intervalTime - new Date()) / 1000).toFixed(2) : 1
  if (pointerLatLon) {
    marker.setBounds(getPointBounds(pointerLatLon, width), pointerLatLon.angle, time)
    if (move || new Date() - moveTimer > 1000 * 5) {
      window.move = true
      changeTransitionMap(time)
      map.setBearing(360 - pointerLatLon.angle)
      map.setView([pointerLatLon.latitude, pointerLatLon.longitude], window.zoom, {
        animate: true,
        pan: {
          duration: time,
          easeLinearity: 1
        }
      })
    }
  }
  window.time = new Date()
}

export function drowMarkIcon(point, markNumber, type) {
  const { L, map } = window

  let icon = null

  if (type === 'saved-mark') {
    icon = createSavedMarkIcon(markNumber)
  }

  if (type === 'temporary-mark') {
    icon = createTemporaryMarkIcon(markNumber)
  }

  if (type === 'grouping-vehicles-mark') {
    icon = createGroupingVehiclesMarkIcon(markNumber)
  }

  const svgIcon = L.divIcon({
    className: `${type}-${markNumber}-svg-icon`,
    html: `${icon}`,
    iconSize: [72, 72],
    iconAnchor: [36, 36]
  })

  L.marker(point, { icon: svgIcon }).addTo(map)
}
