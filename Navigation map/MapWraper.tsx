import { useEffect, useRef, useState } from 'react'
import { store } from '../../../../../store/store'
import { setSettingsBtnVisible } from '../../../../../store/operationStates'
import {
  IMapParam,
  setActiveOperationAngle,
  setActiveOperationData,
  setActiveOperationDeviation,
  setActiveOperationLineIndex,
  setPosition,
  setTickData
} from '../../../../../store/mapParams'
import {
  init,
  changePointerPosition,
  transitionMap,
  drowOtherFields,
  drowAddField,
  clearAddField,
  drowActiveOperation,
  drowOperationGoons,
  clearOperationGoons,
  clearActiveOperation,
  createIcon,
  drowActiveOperationRecordingPoints,
  drowStartIconRemove,
  drowStartIcon,
  clearActiveOperationRecordingPoints,
  drowMarkIcon
} from '../../../../../utils/map/mapScripts.js'
import { IField, IPoint, IPointer } from '../../../../../utils/map/map.types'
import { useDispatch } from 'react-redux'
import {
  getActiveNavigationInitialize,
  getActiveNavigationTick,
  getProgressRecording
} from '../../../../../api/navigationApi/locationApi/locationApi'
import {
  IActiveNavigationInitialize,
  IActiveNavigationTick,
  IActiveNavigationTickData,
  IProgressRecording
} from '../../../../../api/navigationApi/locationApi/locationInterface'
import { useAppSelector } from '../../../../../hooks/useToolkit'
import {
  convertComplitedPoints,
  convertFieldData,
  epsg3395ToLatLon,
  getPolylineGoons
} from '../../../../../utils/map/utils'
import { getProfiles, getUserProfiles } from '../../../../../api/mtaApi/mtaApi'
import { ProfileResponse, userProfilesResponse } from '../../../../../api/mtaApi/mtaInterface'
import { IResponseActiveOperation } from '../../../../../api/navigationApi/mapsApi/mapsInterface'
import { getAction } from '../../../../../api/navigationApi/mapsApi/mapsApi'
import { STEP } from '../../../../../utils/map/constans'
import { Frame } from './MapWraper.styled'
import { getAllMarks } from '@renderer/api/navigationApi/marksApi/marksApi'
import { IMarksResponse } from '@renderer/api/navigationApi/marksApi/marksInterface'

function MapWraper() {
  const frame = useRef<HTMLDivElement>(null)
  const clickTime = useRef<Date>(new Date())
  const [outherFields, setOutherFields] = useState<IField[]>([])
  const [currentField, setCurrentField] = useState<IField>([])
  const [pointer, setPointer] = useState<IPointer | null>(null)
  const dispatch = useDispatch()
  const action: IMapParam = useAppSelector((state) => state.mapParams.action)
  const activeRecord: IMapParam = useAppSelector(
    (state) => state.mapParams.addFieldData.activeRecord
  )
  const activeOperationStatus: IMapParam = useAppSelector(
    (state) => state.mapParams.activeOperationData.status
  )
  const isEmergencyStop: boolean = useAppSelector((state) => state.mapParams.isEmergencyStop)
  const activeOperation: IMapParam = useAppSelector((state) => state.userParameters.selectOperation)
  const isRecordRef = useRef<boolean>(false)
  const isActiveOperationRef = useRef<boolean>(false)
  const isRecordOperationRef = useRef<boolean>(false)
  const startPointRef = useRef<[number, number] | null>(null)
  const initMap = useRef<boolean>(false)
  const workingWidth = useRef<number | null>(null)
  const timerRef: React.MutableRefObject<undefined | ReturnType<typeof setTimeout>> =
    useRef(undefined)

  async function getInitialize(): Promise<void> {
    const res: IActiveNavigationInitialize = await getActiveNavigationInitialize()
    if (res) {
      setOutherFields(convertFieldData(res.otherFields.othersBorders))
      if (res?.mainField?.mainBorders) {
        setCurrentField(convertFieldData([res.mainField.mainBorders]))
      }
    }
    const action: IResponseActiveOperation | null = await getAction()
    if (action?.operation) {
      const activeProfile: ProfileResponse = await getProfiles(action.operation.profileId)
      if (activeProfile) {
        workingWidth.current = activeProfile.workingWidth
      }
    } else {
      //TODO заменить id
      const profile: [] | userProfilesResponse = await getUserProfiles(1)
      const activeProfile: userProfilesResponse | undefined = profile.filter(
        (profile: userProfilesResponse) => profile.isActive
      )[0]
      if (activeProfile?.workingWidth) {
        workingWidth.current = activeProfile.workingWidth
      } else {
        workingWidth.current = STEP
      }
    }
  }

  async function updateOutherFields(): Promise<void> {
    const res: IActiveNavigationInitialize = await getActiveNavigationInitialize()
    if (res) {
      clearAddField()
      drowOtherFields(convertFieldData(res.otherFields.othersBorders))
    }
  }

  useEffect(() => {
    console.log('ТИП АКТИВНОСТИ:', action, 'СТАТУС АКТИВНОЙ ОПЕРАЦИИ:', activeOperationStatus)
    if (
      action === 'active_operation' &&
      (activeOperationStatus === 'executing' ||
        activeOperationStatus === 'pause' ||
        activeOperationStatus === 'recording' ||
        activeOperationStatus === 'end-recording') &&
      initMap.current
    ) {
      if (
        (activeOperationStatus === 'executing' || activeOperationStatus === 'pause') &&
        activeOperation.path
      ) {
        drowOperationGoons(activeOperation.path)
      }
      if (
        (activeOperationStatus === 'recording' || activeOperationStatus === 'end-recording') &&
        startPointRef.current
      ) {
        drowStartIcon(startPointRef.current)
      }
    } else {
      startPointRef.current = null
      clearActiveOperationRecordingPoints()
      clearOperationGoons()
      clearActiveOperation()
      drowStartIconRemove()
    }
  }, [action, activeOperation, initMap.current, startPointRef.current, activeOperationStatus])

  async function getPointer(): Promise<void> {
    const res: IActiveNavigationTick = await getActiveNavigationTick()

    if (res) {
      const { data, vehicle } = res
      const {
        angle,
        speed,
        pitch,
        bunkerFuelLeft,
        roll,
        rollHeight,
        length,
        squareToDo,
        squareCompleted
      } = data
      dispatch(setActiveOperationData(data))
      dispatch(
        setTickData({
          angle,
          speed,
          pitch,
          bunkerFuelLeft,
          roll: { value: roll, height: rollHeight },
          length,
          square: { toDo: squareToDo, completed: squareCompleted }
        })
      )
      const point: IPoint = vehicle
      setPointer(point)
      dispatch(setPosition(point))
      if (initMap.current && workingWidth.current) {
        changePointerPosition(point, workingWidth.current)
      }
      if (isActiveOperationRef.current) {
        activeOperationProgress(data)
        dispatch(setActiveOperationAngle(data.angle))
        dispatch(setActiveOperationDeviation(data.deviation))
        dispatch(setActiveOperationLineIndex(data.lineIndex))
      }
      if (isRecordOperationRef.current) {
        recordOperationProgress(data)
      }
    }
  }

  async function getFieldRecordingData(): Promise<void> {
    const fieldRecordingData: IProgressRecording | undefined = await getProgressRecording()
    if (fieldRecordingData && fieldRecordingData?.completedPoints) {
      drowAddField(fieldRecordingData.completedPoints)
    }
  }

  function recordOperationProgress(data: IActiveNavigationTickData) {
    if (data.completedPoints) {
      drowActiveOperationRecordingPoints(convertComplitedPoints(data.completedPoints))
      if (!startPointRef.current) {
        startPointRef.current = getPolylineGoons(convertComplitedPoints(data.completedPoints))[0]
      }
    }
  }

  function activeOperationProgress(data: IActiveNavigationTickData) {
    if (data.completedPoints) {
      drowActiveOperation(convertComplitedPoints(data.completedPoints))
    }
  }

  function clickFrame(): void {
    clearTimeout(timerRef.current)
    store.dispatch(setSettingsBtnVisible(true))
    clickTime.current = new Date()
    timerRef.current = setTimeout((): void => {
      new Date().getTime() - clickTime.current.getTime() > 1990
        ? store.dispatch(setSettingsBtnVisible(false))
        : null
    }, 60000)
  }

  useEffect((): void => {
    if (outherFields && pointer && !initMap.current && workingWidth.current) {
      init({ outherFields, currentField, pointer, width: workingWidth.current })
      initMap.current = true
    }
  }, [outherFields.length, pointer, currentField.length, workingWidth.current])

  useEffect(() => {
    if (initMap.current) {
      updateOutherFields().then()
    }
  }, [action])

  useEffect(() => {
    if (pointer && workingWidth.current) createIcon(pointer, workingWidth.current, isEmergencyStop)
  }, [isEmergencyStop])

  useEffect(() => {
    isRecordRef.current = !!(action === 'add_field' && activeRecord === 'recording')
    isActiveOperationRef.current = !!(
      action === 'active_operation' &&
      (activeOperationStatus === 'executing' ||
        activeOperationStatus === 'pause' ||
        activeOperationStatus === 'pause-progress')
    )
    isRecordOperationRef.current = !!(
      action === 'active_operation' &&
      (activeOperationStatus === 'end-recording' || activeOperationStatus === 'recording')
    )
  }, [action, activeRecord, activeOperationStatus])

  useEffect(() => {
    async function getMarks() {
      const res: IMarksResponse | null = await getAllMarks()

      if (res) {
        res.savedMarks.forEach((item) => {
          drowMarkIcon(epsg3395ToLatLon({ x: item.xcoord, y: item.ycoord }), item.id, 'saved-mark')
        })

        res.temporaryMarks.forEach((item) => {
          drowMarkIcon(
            epsg3395ToLatLon({ x: item.xcoord, y: item.ycoord }),
            item.id,
            'temporary-mark'
          )
        })
      }
    }

    if (initMap.current) {
      getMarks()
    }
  }, [initMap.current])

  useEffect(() => {
    const mapElem = document.getElementById('map')

    getInitialize().then()
    getPointer().then()

    const interval: NodeJS.Timeout = setInterval((): void => {
      window.intervalTime = new Date()
      getPointer().then()
      if (isRecordRef.current) {
        getFieldRecordingData().then()
      }
    }, 1000)

    frame.current ? frame.current.addEventListener('click', clickFrame) : null

    mapElem?.addEventListener('touchmove', transitionMap)

    return () => {
      clearInterval(interval)
      mapElem?.removeEventListener('touchmove', transitionMap)
      frame.current ? frame.current.removeEventListener('click', clickFrame) : null
      store.dispatch(setSettingsBtnVisible(false))
      clearTimeout(timerRef.current)
    }
  }, [])

  return <Frame id="map" ref={frame} onClick={() => console.log('map click')}></Frame>
}

export default MapWraper
