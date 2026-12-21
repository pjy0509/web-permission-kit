![npm](https://img.shields.io/npm/v/web-permission-kit)
![bundle size](https://img.shields.io/bundlephobia/minzip/web-permission-kit)
![types](https://img.shields.io/npm/types/web-permission-kit)

*English · [한국어](./README.ko.md)*

# web-permission-kit

A TypeScript library for browser permissions that runs down to IE 9.

- Checks, requests and subscribes to the state of ten permissions.
- Every state is `"grant"`, `"denied"`, `"prompt"` or `"unsupported"`.
- Where the Permissions API cannot read a permission, falls back to that permission's own API.

```bash
npm install web-permission-kit
```

## API at a glance

| Member | Type | Description |
| --- | --- | --- |
| `PermissionKit.version` | `string` | Installed package version |
| `PermissionKit.supported` | `boolean` | Whether the Permissions API (`navigator.permissions`) exists |
| `PermissionKit.check(type)` | `Promise<PermissionState>` | Current state, read without asking the user |
| `PermissionKit.request(type)` | `Promise<PermissionState>` | Request a permission, asking the user where needed |
| `PermissionKit.subscribe(type, callback)` | `PermissionUnsubscribe` | Subscribe to state changes |
| `PermissionKit.Type` | `typeof PermissionType` | The `PermissionType` enum |
| `PermissionKit.State` | `typeof PermissionState` | The `PermissionState` enum |

`PermissionState`:

| Member | Value | Meaning |
| --- | --- | --- |
| `Grant` | `"grant"` | Granted |
| `Denied` | `"denied"` | Denied |
| `Prompt` | `"prompt"` | Not granted yet · can be requested |
| `Unsupported` | `"unsupported"` | No API · state cannot be read |

`PermissionType`:

| Member | Value |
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

| Type | Description |
| --- | --- |
| `PermissionKitInstance` | Type of `PermissionKit` |
| `PermissionSubscriber` | `subscribe`'s callback, `(state: PermissionState) => void` |
| `PermissionUnsubscribe` | The unsubscribe function `subscribe` returns, `() => void` |

---

## Usage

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
    // start capturing
  }
})
```

## check

`check(type)` reads the current state without asking the user. Each call reads the state anew.

| Case | Read from |
| --- | --- |
| The Permissions API reads the type | `navigator.permissions.query()` |
| Otherwise, `Notification` | `Notification.permission` |
| Otherwise, `PersistentStorage` | `navigator.storage.persisted()` (`true`: `"grant"`, `false`: `"prompt"`) |
| Otherwise | `"unsupported"` |

The Permissions API cannot read a type where `navigator.permissions` is missing or does not know the type's name. How device sensors are read is under [Device sensors](#device-sensors).

## request

`request(type)` resolves `"grant"` at once where `check` resolves it, and `"unsupported"` where the permission's own API is missing. Otherwise it calls that API. Call it from a user gesture handler (click, tap).

| Type | API called |
| --- | --- |
| `Notification` | `Notification.requestPermission()` |
| `Geolocation` | `navigator.geolocation.getCurrentPosition()` |
| `Camera`, `Microphone` | `navigator.mediaDevices.getUserMedia()` or a prefixed `getUserMedia()` · the stream stopped at once |
| `ClipboardRead` | `navigator.clipboard.read()` |
| `ClipboardWrite` | none (resolves the `check` state) |
| `MIDI` | `navigator.requestMIDIAccess()` without `sysex` |
| `PersistentStorage` | `navigator.storage.persist()` |
| `DeviceOrientation`, `DeviceMotion` | `DeviceOrientationEvent.requestPermission()`, `DeviceMotionEvent.requestPermission()` |

The result after the call:

1. `"grant"` where the API allowed access
2. Otherwise the state the Permissions API reads, where it reads the type
3. Otherwise the API's own answer: a refusal is `"denied"` (`"prompt"` for `ClipboardRead` and `PersistentStorage`), any other failure `"unsupported"`

- `ClipboardWrite` never asks the user. `clipboard.write()` inside a user gesture handler can succeed while `check` resolves `"prompt"` or `"unsupported"`.
- `Geolocation` also resolves when the `PermissionStatus` `change` event reports `"granted"` or `"denied"`, without waiting for a position.
- In Firefox 52 and earlier, `Geolocation` stays pending after the user closes the prompt with Not Now, until the user allows or denies location from the address bar.
- For `sysex`, call `navigator.requestMIDIAccess({ sysex: true })` yourself.

## Device sensors

`DeviceOrientation` and `DeviceMotion` do not use the Permissions API.

| Browser | `check` and `request` |
| --- | --- |
| No `DeviceOrientationEvent` / `DeviceMotionEvent` | `"unsupported"` |
| The event without `requestPermission()` | `"grant"`, without checking that the device has the sensor |
| The event with `requestPermission()` | the list below |

Where the event has `requestPermission()`:

- `check` waits 50 ms for a sensor event. With an event it returns `"grant"`; without one it calls `requestPermission()`.
- A sensor the user already allowed or denied resolves `"grant"` or `"denied"`.
- For a sensor not decided yet, the user is asked only from a user gesture handler. Outside one, `check` and `request` resolve `"prompt"`.
- Call `request` inside a user gesture handler and `check` outside one. Inside one, `check` can ask the user.

## Subscribing to changes

```js
import PermissionKit, { PermissionType } from 'web-permission-kit'

const unsubscribe = PermissionKit.subscribe(PermissionType.Camera, (state) => {
  console.log('camera permission:', state)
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

- The callback runs once with the current state, then on each change. The same state twice in a row runs it once.
- Changes are detected by the `PermissionStatus` `change` event and by a re-check. The re-check runs 200 ms after the page returns to the foreground (`focus`, `visibilitychange`, Cordova's `resume`, `pageshow` on iOS before 8).
- Where the Permissions API cannot read the type, from the re-check alone.
- For a device sensor, the callback runs once on subscribing.
- The unsubscribe function removes every listener. Unsubscribing before the first call cancels it.

---

## Notes

- The promises `check` and `request` return never reject.
- The methods work when taken off `PermissionKit`: `const { check, request, subscribe } = PermissionKit`.
- `navigator.permissions`, `Notification`, `navigator.geolocation`, `navigator.clipboard`, `navigator.storage` and `getUserMedia` are read when the library loads. Load a polyfill for any of them before the library.

## Browser support

Runs down to **IE 9**. IE 9–11 have no `Promise`: load a `Promise` polyfill before calling `check`, `request` or `subscribe`.

Types the Permissions API reads:

| Type | Browsers |
| --- | --- |
| `Notification` | Chrome 43, Edge 79, Firefox 46, Safari 16.4 |
| `Geolocation` | Chrome 43, Edge 79, Firefox 46, Safari 16 |
| `Camera`, `Microphone` | Chrome 64, Edge 79, Firefox 132, Safari 16 |
| `ClipboardRead`, `ClipboardWrite` | Chrome 64, Edge 79 |
| `MIDI` | Chrome 43, Edge 79, Firefox 110 |
| `PersistentStorage` | Chrome 71, Edge 79, Firefox 53 |

IE and Android WebView have no Permissions API. `DeviceOrientationEvent.requestPermission()` and `DeviceMotionEvent.requestPermission()` are supported from Safari on iOS 14.5, Chrome 152, Edge 152 and Opera 136.

Versions from MDN browser-compat-data.
