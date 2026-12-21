![npm](https://img.shields.io/npm/v/web-permission-kit)
![bundle size](https://img.shields.io/bundlephobia/minzip/web-permission-kit)
![types](https://img.shields.io/npm/types/web-permission-kit)

*[English](./README.md) · 한국어*

# web-permission-kit

IE 9까지 동작하는 TypeScript 브라우저 권한 라이브러리입니다.

- 권한 10종의 상태 조회, 요청, 구독을 지원합니다.
- 모든 상태는 `"grant"`, `"denied"`, `"prompt"`, `"unsupported"` 중 하나입니다.
- Permissions API로 조회할 수 없는 권한은 해당 권한의 API로 폴백합니다.

```bash
npm install web-permission-kit
```

## API 한눈에 보기

| 멤버 | 타입 | 설명 |
| --- | --- | --- |
| `PermissionKit.version` | `string` | 설치된 패키지 버전 |
| `PermissionKit.supported` | `boolean` | Permissions API(`navigator.permissions`) 존재 여부 |
| `PermissionKit.check(type)` | `Promise<PermissionState>` | 허용 확인 창 없이 현재 상태 조회 |
| `PermissionKit.request(type)` | `Promise<PermissionState>` | 권한 요청(필요하면 허용 확인 창 표시) |
| `PermissionKit.subscribe(type, callback)` | `PermissionUnsubscribe` | 상태 변경 구독 |
| `PermissionKit.Type` | `typeof PermissionType` | `PermissionType` 열거형 |
| `PermissionKit.State` | `typeof PermissionState` | `PermissionState` 열거형 |

`PermissionState`:

| 멤버 | 값 | 의미 |
| --- | --- | --- |
| `Grant` | `"grant"` | 허용 |
| `Denied` | `"denied"` | 거부 |
| `Prompt` | `"prompt"` | 아직 허용되지 않음 · 요청 가능 |
| `Unsupported` | `"unsupported"` | API 없음 · 상태 확인 불가 |

`PermissionType`:

| 멤버 | 값 |
| --- | --- |
| `Notification` | `"notifications"` |
| `Geolocation` | `"geolocation"` |
| `Camera` | `"camera"` |
| `Microphone` | `"microphone"` |
| `ClipboardRead` | `"clipboard-read"` |
| `ClipboardWrite` | `"clipboard-write"` |
| `MIDI` | `"midi"` |
| `DeviceOrientation` | `"device-orientation"` |
| `DeviceMotion` | `"device-motion"` |
| `PersistentStorage` | `"persistent-storage"` |

| 타입 | 설명 |
| --- | --- |
| `PermissionKitInstance` | `PermissionKit`의 타입 |
| `PermissionSubscriber` | `subscribe`의 콜백, `(state: PermissionState) => void` |
| `PermissionUnsubscribe` | `subscribe`가 반환하는 구독 해제 함수, `() => void` |

---

## 사용법

```js
// ESM
import PermissionKit, { PermissionType, PermissionState } from 'web-permission-kit'

// CommonJS
const { default: PermissionKit, PermissionType, PermissionState } = require('web-permission-kit')
```

```html
<!-- UMD -->
<script src="https://unpkg.com/web-permission-kit/dist/permission-kit.umd.min.js"></script>
<script>
    var PermissionKit = window.PermissionKit.default
    var PermissionType = window.PermissionKit.PermissionType

    PermissionKit.check(PermissionType.ClipboardRead).then(function (state) {
        console.log(state)
    })

    document.getElementById('enable').onclick = function () {
        PermissionKit.request(PermissionType.DeviceOrientation).then(function (state) {
            console.log(state)
        })
    }
</script>
```

```ts
// TypeScript
import PermissionKit, { PermissionType, PermissionState } from 'web-permission-kit'

async function ensure(type: PermissionType): Promise<boolean> {
  const state: PermissionState = await PermissionKit.check(type)

  if (state === PermissionState.Grant) return true
  if (state === PermissionState.Denied) return false

  return (await PermissionKit.request(type)) === PermissionState.Grant   // "prompt", "unsupported"
}

button.addEventListener('click', async () => {
  if (await ensure(PermissionKit.Type.Camera)) {
    // 캡처 시작
  }
})
```

## check

`check(type)`는 허용 확인 창을 표시하지 않고 현재 상태를 조회합니다. 호출할 때마다 새로 조회합니다.

| 조건 | 조회 방법 |
| --- | --- |
| Permissions API로 조회 가능 | `navigator.permissions.query()` |
| 조회 불가, `Notification` | `Notification.permission` |
| 조회 불가, `PersistentStorage` | `navigator.storage.persisted()`(`true`: `"grant"`, `false`: `"prompt"`) |
| 조회 불가, 나머지 권한 | `"unsupported"` |

`navigator.permissions`가 없거나 권한 이름을 지원하지 않으면 Permissions API로 조회할 수 없습니다. 기기 센서의 조회 방법은 [기기 센서](#기기-센서)에 있습니다.

## request

`request(type)`는 `check`가 `"grant"`를 반환하면 바로 `"grant"`로, 해당 권한의 API가 없으면 `"unsupported"`로 이행됩니다. 나머지 경우에는 해당 권한의 API를 호출합니다. 사용자 제스처 핸들러(클릭, 탭)에서 호출합니다.

| 권한 | 호출하는 API |
| --- | --- |
| `Notification` | `Notification.requestPermission()` |
| `Geolocation` | `navigator.geolocation.getCurrentPosition()` |
| `Camera`, `Microphone` | `navigator.mediaDevices.getUserMedia()` 또는 접두사가 붙은 `getUserMedia()` · 스트림은 바로 중지 |
| `ClipboardRead` | `navigator.clipboard.read()` |
| `ClipboardWrite` | 없음(`check` 결과 반환) |
| `MIDI` | `navigator.requestMIDIAccess()`(`sysex` 제외) |
| `PersistentStorage` | `navigator.storage.persist()` |
| `DeviceOrientation`, `DeviceMotion` | `DeviceOrientationEvent.requestPermission()`, `DeviceMotionEvent.requestPermission()` |

API를 호출한 뒤의 결과는 아래 순서로 정합니다.

1. API가 접근을 허용하면 `"grant"`
2. 허용하지 않았고 Permissions API로 조회할 수 있으면 조회한 상태
3. 조회할 수 없으면 API의 응답: 거부는 `"denied"`(`ClipboardRead`, `PersistentStorage`는 `"prompt"`), 기타 실패는 `"unsupported"`

- `ClipboardWrite`는 허용 확인 창을 표시하지 않습니다. 사용자 제스처 핸들러 안의 `clipboard.write()`는 `check`가 `"prompt"`나 `"unsupported"`를 반환해도 성공할 수 있습니다.
- `Geolocation`은 `PermissionStatus`의 `change` 이벤트로 상태가 `"granted"`나 `"denied"`로 바뀌어도 이행됩니다. 위치 정보는 기다리지 않습니다.
- Firefox 52 이하에서 사용자가 허용 확인 창을 Not Now로 닫으면 `Geolocation`은 이행되지 않습니다. 이후 사용자가 주소 표시줄에서 위치 정보를 허용하거나 거부하면 이행됩니다.
- `sysex`가 필요하면 `navigator.requestMIDIAccess({ sysex: true })`를 직접 호출합니다.

## 기기 센서

`DeviceOrientation`, `DeviceMotion`은 Permissions API를 사용하지 않습니다.

| 브라우저 | `check`, `request` 결과 |
| --- | --- |
| `DeviceOrientationEvent` / `DeviceMotionEvent` 없음 | `"unsupported"` |
| 이벤트에 `requestPermission()` 없음 | `"grant"`(기기의 센서 유무는 확인하지 않음) |
| 이벤트에 `requestPermission()` 있음 | 아래 목록 |

이벤트에 `requestPermission()`이 있는 브라우저:

- `check`는 센서 이벤트를 50ms 동안 기다립니다. 이벤트가 발생하면 `"grant"`를 반환하고, 발생하지 않으면 `requestPermission()`을 호출합니다.
- 사용자가 이미 허용하거나 거부한 센서에는 `"grant"` 또는 `"denied"`를 반환합니다.
- 아직 결정하지 않은 센서의 허용 확인 창은 사용자 제스처 핸들러 안에서만 표시됩니다. 핸들러 밖에서는 `check`와 `request` 모두 `"prompt"`로 이행됩니다.
- `request`는 사용자 제스처 핸들러 안에서, `check`는 핸들러 밖에서 호출합니다. 핸들러 안에서 호출한 `check`는 허용 확인 창을 표시할 수 있습니다.

## 상태 변경 구독

```js
import PermissionKit, { PermissionType } from 'web-permission-kit'

const unsubscribe = PermissionKit.subscribe(PermissionType.Camera, (state) => {
  console.log('카메라 권한:', state)
})

unsubscribe()
```

```ts
import PermissionKit, {
  PermissionType,
  type PermissionSubscriber,
  type PermissionUnsubscribe,
} from 'web-permission-kit'

const onCameraChange: PermissionSubscriber = (state) => render(state)
const off: PermissionUnsubscribe = PermissionKit.subscribe(PermissionType.Camera, onCameraChange)
```

- 콜백은 구독할 때 현재 상태로 한 번 호출되고, 이후 상태가 바뀔 때마다 호출됩니다. 같은 상태가 연속되면 한 번만 호출됩니다.
- 상태 변경은 `PermissionStatus`의 `change` 이벤트와 재조회로 감지합니다. 재조회는 페이지가 다시 포그라운드로 전환되고 200ms 후에 실행됩니다(`focus`, `visibilitychange`, Cordova의 `resume`, iOS 8 미만의 `pageshow`).
- Permissions API로 조회할 수 없는 권한은 재조회로만 감지합니다.
- 기기 센서의 콜백은 구독할 때 한 번만 호출됩니다.
- 구독 해제 함수는 모든 리스너를 제거합니다. 첫 호출 전에 구독을 해제하면 콜백은 호출되지 않습니다.

---

## 참고

- `check`와 `request`가 반환하는 `Promise`는 거부되지 않습니다.
- 메서드는 `PermissionKit`에서 분리해도 동작합니다(`const { check, request, subscribe } = PermissionKit`).
- `navigator.permissions`, `Notification`, `navigator.geolocation`, `navigator.clipboard`, `navigator.storage`, `getUserMedia`는 라이브러리를 불러올 때 확인합니다. 해당 API의 폴리필은 라이브러리보다 먼저 불러옵니다.

## 브라우저 지원

**IE 9**까지 동작합니다. IE 9–11에는 `Promise`가 없습니다. `check`, `request`, `subscribe`를 호출하기 전에 `Promise` 폴리필을 불러옵니다.

Permissions API로 조회할 수 있는 권한:

| 권한 | 브라우저 |
| --- | --- |
| `Notification` | Chrome 43, Edge 79, Firefox 46, Safari 16.4 |
| `Geolocation` | Chrome 43, Edge 79, Firefox 46, Safari 16 |
| `Camera`, `Microphone` | Chrome 64, Edge 79, Firefox 132, Safari 16 |
| `ClipboardRead`, `ClipboardWrite` | Chrome 64, Edge 79 |
| `MIDI` | Chrome 43, Edge 79, Firefox 110 |
| `PersistentStorage` | Chrome 71, Edge 79, Firefox 53 |

IE와 Android 웹뷰에는 Permissions API가 없습니다. `DeviceOrientationEvent.requestPermission()`과 `DeviceMotionEvent.requestPermission()`은 iOS Safari 14.5, Chrome 152, Edge 152, Opera 136부터 지원합니다.

버전은 MDN browser-compat-data 기준입니다.
