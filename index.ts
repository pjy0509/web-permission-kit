import packageJSON from "./package.json" with {type: 'json'};
import PlatformKit from 'web-platform-kit';

declare const global: unknown;

type LegacyUserMedia = (constraints: MediaStreamConstraints, successCallback: (stream: MediaStream) => void, errorCallback: (error: unknown) => void) => void;

// Streams before getTracks (Chrome 38, Firefox 34) have stop() on the stream itself
interface StreamLike {
    getTracks?(): MediaStreamTrack[];

    stop?(): void;
}

interface NavigatorLike extends Partial<Navigator> {
    getUserMedia?: LegacyUserMedia;

    webkitGetUserMedia?: LegacyUserMedia;

    mozGetUserMedia?: LegacyUserMedia;

    msGetUserMedia?: LegacyUserMedia;
}

interface GlobalLike {
    navigator?: NavigatorLike;
    window?: Window;
    document?: Document;
    cordova?: unknown;
    Notification?: typeof Notification;
    DeviceOrientationEvent?: DeviceOrientationEventWithPermission;
    DeviceMotionEvent?: DeviceMotionEventWithPermission;

    addEventListener?(type: string, listener: () => void, options?: { once?: boolean }): void;

    removeEventListener?(type: string, listener: () => void): void;
}

type SupportedPermissionState = 'denied' | 'granted' | 'prompt';
type SafariDeviceSensorEventType = 'deviceorientation' | 'devicemotion';
type RequestPermission = () => Promise<SupportedPermissionState>;
type DeviceOrientationEventWithPermission = typeof DeviceOrientationEvent & { requestPermission?: RequestPermission };
type DeviceMotionEventWithPermission = typeof DeviceMotionEvent & { requestPermission?: RequestPermission };
type FocusEventKey = 'focus' | 'visibilitychange';
type Resolve = (state: PermissionState) => void;
export declare type PermissionSubscriber = (state: PermissionState) => void;
export declare type PermissionUnsubscribe = () => void;

/**
 * Checks, requests and watches browser permissions through one interface.
 *
 * @remarks
 * `check` reads the current state without asking the user; `request` may ask. Where the
 * Permissions API cannot read a type, both fall back to the type's own API. Neither
 * rejects. Device sensors (`DeviceOrientation` / `DeviceMotion`) are read once by `subscribe`.
 *
 * @example
 * ```ts
 * const state = await PermissionKit.check(PermissionKit.Type.Camera);
 * if (state === PermissionKit.State.Prompt) {
 *   await PermissionKit.request(PermissionKit.Type.Camera);
 * }
 * ```
 */
export interface PermissionKitInstance {
    /**
     * Enum of permission types (alias of the named {@link PermissionType} export).
     */
    readonly Type: typeof PermissionType;

    /**
     * Enum of permission states (alias of the named {@link PermissionState} export).
     */
    readonly State: typeof PermissionState;

    /**
     * The installed package version.
     */
    readonly version: string;

    /**
     * Whether the Permissions API (`navigator.permissions`) exists.
     *
     * @remarks
     * Where it is missing or does not know a type, `check` reads `Notification.permission` for
     * `Notification` and `navigator.storage.persisted()` for `PersistentStorage`, and resolves
     * `'unsupported'` for the other types. `request` resolves the state the type's own API gave.
     */
    get supported(): boolean;

    /**
     * Requests a permission, asking the user when needed.
     *
     * @param type - The permission to request.
     * @returns `'grant'` at once where `check` resolves it. Otherwise the type's own API is called:
     * `'grant'` where it allowed access, else the Permissions API's state where it reads the type,
     * else the state the API's own answer gives. `'unsupported'` where the type's API is missing.
     *
     * @remarks
     * Never rejects. Call it from a user gesture handler: for a sensor not decided yet, the user is
     * asked only from one, and it resolves `'prompt'` outside one. `ClipboardWrite` asks nothing and resolves
     * the queried state. `Geolocation` also resolves when a `PermissionStatus` `change` event reports
     * `'granted'` or `'denied'`, without waiting for a position.
     */
    request(type: PermissionType): Promise<PermissionState>;

    /**
     * Reads the current permission state without asking the user.
     *
     * @param type - The permission to read.
     * @returns `'grant'`, `'denied'`, `'prompt'`, or `'unsupported'`.
     *
     * @remarks
     * Never rejects, and reads the state anew on each call. For a sensor it waits 50 ms for a
     * sensor event; call it outside a user gesture handler, where it never asks the user.
     */
    check(type: PermissionType): Promise<PermissionState>;

    /**
     * Calls `callback` with the current state, then on each change.
     *
     * @param type - The permission to watch.
     * @param callback - Called with the state, never twice in a row with the same state.
     * @returns A function that unsubscribes and removes every listener.
     *
     * @remarks
     * Changes come from the `PermissionStatus` `change` event and from a re-check 200 ms after
     * the page returns to the foreground; where the Permissions API cannot read the type,
     * from the re-check alone. A sensor is read once. Unsubscribing before the first call
     * cancels it.
     */
    subscribe(type: PermissionType, callback: PermissionSubscriber): PermissionUnsubscribe;
}

interface SafariDeviceSensorEventMap {
    event: DeviceOrientationEventWithPermission | DeviceMotionEventWithPermission,
    type: SafariDeviceSensorEventType
}

interface FocusEventConfig {
    type: Partial<Record<FocusEventKey, string>>,
    target: Partial<Record<FocusEventKey, EventTarget>>
}

export enum PermissionType {
    Notification = 'notifications',
    Geolocation = 'geolocation',
    Camera = 'camera',
    ClipboardRead = 'clipboard-read',
    ClipboardWrite = 'clipboard-write',
    Microphone = 'microphone',
    MIDI = 'midi',
    DeviceOrientation = 'device-orientation',
    DeviceMotion = 'device-motion',
    PersistentStorage = 'persistent-storage',
}

export enum PermissionState {
    Grant = 'grant',
    Denied = 'denied',
    Prompt = 'prompt',
    Unsupported = 'unsupported',
}

const FOCUS_REFRESH_DEBOUNCE: number = 200;
const SENSOR_EVENT_WAIT: number = 50;

function getGlobal(): GlobalLike {
    if (typeof globalThis !== 'undefined') return globalThis as GlobalLike;
    if (typeof self !== 'undefined') return self as GlobalLike;
    if (typeof window !== 'undefined') return window as GlobalLike;
    if (typeof global !== 'undefined') return global as GlobalLike;

    return {};
}

const GLOBAL: GlobalLike = getGlobal();

const NAVIGATOR: NavigatorLike | undefined = GLOBAL.navigator;
const PERMISSIONS: Permissions | undefined = typeof NAVIGATOR !== 'undefined' && NAVIGATOR !== null ? NAVIGATOR.permissions : undefined;
const NOTIFICATION: typeof Notification | undefined = GLOBAL.Notification;
const GEOLOCATION: Geolocation | undefined = typeof NAVIGATOR !== 'undefined' && NAVIGATOR !== null ? NAVIGATOR.geolocation : undefined;
const CLIPBOARD: Clipboard | undefined = typeof NAVIGATOR !== 'undefined' && NAVIGATOR !== null ? NAVIGATOR.clipboard : undefined;
const STORAGE: StorageManager | undefined = typeof NAVIGATOR !== 'undefined' && NAVIGATOR !== null ? NAVIGATOR.storage : undefined;

const getUserMedia: ((constraints?: MediaStreamConstraints) => Promise<MediaStream>) | undefined = (function (): ((constraints?: MediaStreamConstraints) => Promise<MediaStream>) | undefined {
    if (typeof NAVIGATOR === 'undefined' || NAVIGATOR === null) return undefined;
    if (typeof NAVIGATOR.mediaDevices !== 'undefined' && typeof NAVIGATOR.mediaDevices.getUserMedia !== 'undefined') return NAVIGATOR.mediaDevices.getUserMedia.bind(NAVIGATOR.mediaDevices);

    const legacy: LegacyUserMedia | undefined = (function (): LegacyUserMedia | undefined {
        if (typeof NAVIGATOR.getUserMedia !== 'undefined') return NAVIGATOR.getUserMedia;
        if (typeof NAVIGATOR.webkitGetUserMedia !== 'undefined') return NAVIGATOR.webkitGetUserMedia;
        if (typeof NAVIGATOR.mozGetUserMedia !== 'undefined') return NAVIGATOR.mozGetUserMedia;
        if (typeof NAVIGATOR.msGetUserMedia !== 'undefined') return NAVIGATOR.msGetUserMedia;

        return undefined;
    })();

    if (typeof legacy !== 'undefined') {
        return function legacyUserMedia(constraints: MediaStreamConstraints = {}): Promise<MediaStream> {
            return new Promise(function (resolve: (stream: MediaStream) => void, reject: (error: unknown) => void): void {
                legacy.call(NAVIGATOR, constraints, resolve, reject);
            });
        };
    }

    return undefined;
})();

function toPermissionState(permission: SupportedPermissionState | NotificationPermission): PermissionState {
    switch (permission) {
        case 'granted':
            return PermissionState.Grant;
        case 'denied':
            return PermissionState.Denied;
        case 'prompt':
        case 'default':
            return PermissionState.Prompt;
        default:
            return PermissionState.Unsupported;
    }
}

function toSafariSensorEventMap(type: PermissionType): SafariDeviceSensorEventMap | undefined {
    switch (type) {
        case PermissionType.DeviceOrientation:
            return {
                event: GLOBAL.DeviceOrientationEvent as DeviceOrientationEventWithPermission,
                type: 'deviceorientation',
            }
        case PermissionType.DeviceMotion:
            return {
                event: GLOBAL.DeviceMotionEvent as DeviceMotionEventWithPermission,
                type: 'devicemotion',
            }
        default:
            return undefined;
    }
}

function toDescriptor(type: PermissionType): PermissionDescriptor {
    return {name: type as PermissionName};
}

function isSensor(type: PermissionType): boolean {
    return type === PermissionType.DeviceOrientation || type === PermissionType.DeviceMotion;
}

function errorName(error: unknown): string {
    if (typeof error === 'string') return error;
    if (error !== null && typeof error === 'object' && typeof (error as { name?: unknown }).name === 'string') return (error as { name: string }).name;

    return '';
}

// getUserMedia's rejections; PermissionDeniedError, PermissionDismissedError and TrackStartError are Chrome's names before 64 (webrtc adapter.js)
function toMediaErrorState(error: unknown): PermissionState {
    switch (errorName(error)) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
        case 'SecurityError':
            return PermissionState.Denied;
        case 'PermissionDismissedError':
            return PermissionState.Prompt;
        // Raised after the user allowed access (Media Capture and Streams)
        case 'NotReadableError':
        case 'TrackStartError':
        case 'AbortError':
            return PermissionState.Grant;
        default:
            return PermissionState.Unsupported;
    }
}

// PERMISSION_DENIED is 1; POSITION_UNAVAILABLE (2) and TIMEOUT (3) are raised after the user allowed (Geolocation API)
function toPositionErrorState(error: GeolocationPositionError | null): PermissionState {
    const code: number = error !== null && typeof error === 'object' ? error.code : 0;

    if (code === 1) return PermissionState.Denied;
    if (code === 2 || code === 3) return PermissionState.Grant;

    return PermissionState.Unsupported;
}

function stopStream(stream: StreamLike): void {
    if (typeof stream.getTracks === 'function') {
        const tracks: MediaStreamTrack[] = stream.getTracks();

        for (let i: number = 0; i < tracks.length; i++) tracks[i].stop();
    } else if (typeof stream.stop === 'function') {
        stream.stop();
    }
}

// A throw inside `run` resolves `fallback`: no method rejects or stays pending
function settle(run: (resolve: Resolve) => void, fallback: PermissionState): Promise<PermissionState> {
    return new Promise<PermissionState>(function (resolve: Resolve): void {
        try {
            run(resolve);
        } catch (_: unknown) {
            resolve(fallback);
        }
    });
}

// The state read without the Permissions API
function readWithoutQuery(type: PermissionType): Promise<PermissionState> {
    return settle(function (resolve: Resolve): void {
        if (type === PermissionType.Notification && typeof NOTIFICATION !== 'undefined') return resolve(toPermissionState(NOTIFICATION.permission));

        if (type === PermissionType.PersistentStorage && typeof STORAGE !== 'undefined' && typeof STORAGE.persisted === 'function') {
            STORAGE
                .persisted()
                .then(function (persisted: boolean): void {
                    resolve(persisted ? PermissionState.Grant : PermissionState.Prompt);
                })
                .then(undefined, function (): void {
                    resolve(PermissionState.Unsupported);
                });

            return;
        }

        resolve(PermissionState.Unsupported);
    }, PermissionState.Unsupported);
}

function queryState(type: PermissionType): Promise<PermissionState> {
    const permissions: Permissions | undefined = PERMISSIONS;

    if (typeof permissions === 'undefined') return readWithoutQuery(type);

    return new Promise<PermissionState>(function (resolve: Resolve): void {
        function fallback(): void {
            readWithoutQuery(type).then(resolve);
        }

        try {
            permissions
                .query(toDescriptor(type))
                .then(function (status: PermissionStatus): void {
                    resolve(toPermissionState(status.state));
                })
                .then(undefined, fallback);
        } catch (_: unknown) {
            fallback();
        }
    });
}

function requestSensorPermission(event: DeviceOrientationEventWithPermission | DeviceMotionEventWithPermission): Promise<PermissionState> {
    return settle(function (resolve: Resolve): void {
        event
            .requestPermission!()
            .then(function (permission: SupportedPermissionState): void {
                resolve(toPermissionState(permission));
            })
            .then(undefined, function (): void {
                resolve(PermissionState.Prompt);
            });
    }, PermissionState.Prompt);
}

function sensorState(type: PermissionType): Promise<PermissionState> {
    return settle(function (resolve: Resolve): void {
        const sensor: SafariDeviceSensorEventMap | undefined = toSafariSensorEventMap(type);

        if (typeof sensor === 'undefined' || typeof sensor.event === 'undefined') return resolve(PermissionState.Unsupported);
        if (typeof sensor.event.requestPermission !== 'function') return resolve(PermissionState.Grant);
        if (typeof GLOBAL.addEventListener !== 'function') return resolve(PermissionState.Prompt);

        let fired: boolean = false;

        function listener(): void {
            fired = true;
        }

        GLOBAL.addEventListener(sensor.type, listener, {once: true});

        // An allowed sensor fires events; without one, requestPermission() outside a gesture shows no prompt
        setTimeout(function (): void {
            try {
                if (typeof GLOBAL.removeEventListener === 'function') GLOBAL.removeEventListener(sensor.type, listener);
            } catch (_: unknown) {
            }

            if (fired) return resolve(PermissionState.Grant);

            requestSensorPermission(sensor.event).then(resolve);
        }, SENSOR_EVENT_WAIT);
    }, PermissionState.Prompt);
}

function checkState(type: PermissionType): Promise<PermissionState> {
    return isSensor(type) ? sensorState(type) : queryState(type);
}

// The state the type's own API gave, or undefined where that API is missing
function askType(type: PermissionType): Promise<PermissionState> | undefined {
    const nav: NavigatorLike | undefined = NAVIGATOR;
    const notification: typeof Notification | undefined = NOTIFICATION;
    const geolocation: Geolocation | undefined = GEOLOCATION;
    const clipboard: Clipboard | undefined = CLIPBOARD;
    const storage: StorageManager | undefined = STORAGE;
    const userMedia: ((constraints?: MediaStreamConstraints) => Promise<MediaStream>) | undefined = getUserMedia;

    switch (type) {
        case PermissionType.Notification:
            if (typeof notification === 'undefined' || typeof notification.requestPermission !== 'function') return undefined;

            return settle(function (resolve: Resolve): void {
                function answer(permission: NotificationPermission): void {
                    resolve(toPermissionState(permission));
                }

                // Safari before 15 answers through the callback alone
                const result: Promise<NotificationPermission> | undefined = notification.requestPermission(answer);

                if (typeof result !== 'undefined' && result !== null && typeof result.then === 'function') {
                    result
                        .then(answer)
                        .then(undefined, function (): void {
                            resolve(PermissionState.Unsupported);
                        });
                }
            }, PermissionState.Unsupported);
        case PermissionType.Geolocation:
            if (typeof geolocation === 'undefined') return undefined;

            return settle(function (resolve: Resolve): void {
                const permissions: Permissions | undefined = PERMISSIONS;
                let status: PermissionStatus | undefined;
                let settled: boolean = false;

                function finish(state: PermissionState): void {
                    if (settled) return;

                    settled = true;

                    try {
                        if (typeof status !== 'undefined') status.removeEventListener('change', decided);
                    } catch (_: unknown) {
                    }

                    resolve(state);
                }

                // The user's decision settles it: with no timeout, the browser may look for a position forever
                function decided(): void {
                    if (typeof status === 'undefined') return;

                    const state: PermissionState = toPermissionState(status.state);

                    if (state === PermissionState.Grant || state === PermissionState.Denied) finish(state);
                }

                geolocation.getCurrentPosition(function (): void {
                    finish(PermissionState.Grant);
                }, function (error: GeolocationPositionError | null): void {
                    finish(toPositionErrorState(error));
                });

                if (typeof permissions === 'undefined') return;

                try {
                    permissions
                        .query(toDescriptor(type))
                        .then(function (queried: PermissionStatus): void {
                            if (settled) return;

                            status = queried;
                            status.addEventListener('change', decided);
                            decided();
                        })
                        .then(undefined, function (): void {
                        });
                } catch (_: unknown) {
                }
            }, PermissionState.Unsupported);
        case PermissionType.Camera:
        case PermissionType.Microphone:
            if (typeof userMedia === 'undefined') return undefined;

            return settle(function (resolve: Resolve): void {
                userMedia({
                    video: type === PermissionType.Camera,
                    audio: type === PermissionType.Microphone,
                })
                    .then(function (stream: MediaStream): void {
                        resolve(PermissionState.Grant);
                        stopStream(stream);
                    })
                    .then(undefined, function (error: unknown): void {
                        resolve(toMediaErrorState(error));
                    });
            }, PermissionState.Unsupported);
        case PermissionType.ClipboardRead:
            if (typeof clipboard === 'undefined' || typeof clipboard.read !== 'function') return undefined;

            return settle(function (resolve: Resolve): void {
                // Firefox and Safari ask on every read and keep no decision
                clipboard
                    .read()
                    .then(function (): void {
                        resolve(PermissionState.Grant);
                    })
                    .then(undefined, function (): void {
                        resolve(PermissionState.Prompt);
                    });
            }, PermissionState.Unsupported);
        case PermissionType.MIDI:
            if (typeof nav === 'undefined' || nav === null || typeof nav.requestMIDIAccess !== 'function') return undefined;

            return settle(function (resolve: Resolve): void {
                nav
                    .requestMIDIAccess!()
                    .then(function (): void {
                        resolve(PermissionState.Grant);
                    })
                    .then(undefined, function (error: unknown): void {
                        resolve(errorName(error) === 'NotAllowedError' ? PermissionState.Denied : PermissionState.Unsupported);
                    });
            }, PermissionState.Unsupported);
        case PermissionType.PersistentStorage:
            if (typeof storage === 'undefined' || typeof storage.persist !== 'function') return undefined;

            return settle(function (resolve: Resolve): void {
                storage
                    .persist()
                    .then(function (persisted: boolean): void {
                        resolve(persisted ? PermissionState.Grant : PermissionState.Prompt);
                    })
                    .then(undefined, function (): void {
                        resolve(PermissionState.Unsupported);
                    });
            }, PermissionState.Unsupported);
        default:
            return undefined;
    }
}

function askSensor(type: PermissionType): PermissionState | Promise<PermissionState> {
    const sensor: SafariDeviceSensorEventMap | undefined = toSafariSensorEventMap(type);

    if (typeof sensor === 'undefined' || typeof sensor.event === 'undefined') return PermissionState.Unsupported;
    if (typeof sensor.event.requestPermission !== 'function') return PermissionState.Grant;

    return requestSensorPermission(sensor.event);
}

function requestState(type: PermissionType): Promise<PermissionState> {
    return checkState(type)
        .then(function (state: PermissionState): PermissionState | Promise<PermissionState> {
            if (state === PermissionState.Grant) return state;
            if (isSensor(type)) return askSensor(type);

            // Query only: a write would replace the clipboard
            if (type === PermissionType.ClipboardWrite) return typeof CLIPBOARD !== 'undefined' && typeof CLIPBOARD.write === 'function' ? state : PermissionState.Unsupported;

            const asked: Promise<PermissionState> | undefined = askType(type);

            if (typeof asked === 'undefined') return PermissionState.Unsupported;

            return asked.then(function (answer: PermissionState): PermissionState | Promise<PermissionState> {
                if (answer === PermissionState.Grant) return answer;

                return checkState(type).then(function (current: PermissionState): PermissionState {
                    return current === PermissionState.Unsupported ? answer : current;
                });
            });
        })
        .then(undefined, function (): PermissionState {
            return PermissionState.Unsupported;
        });
}

function getFocusContext(): { window: Window, document: Document } {
    const local: { window: Window, document: Document } = {window: GLOBAL.window as Window, document: GLOBAL.document as Document};

    try {
        const top: Window | null = (GLOBAL.window as Window).top;

        if (top === null) return local;

        return {window: top, document: top.document};
    } catch (_: unknown) {
        return local;
    }
}

function resolveFocusEventConfig(): FocusEventConfig {
    const context: { window: Window, document: Document } = getFocusContext();
    const top: Window = context.window;
    const topDocument: Document = context.document;
    const type: Partial<Record<FocusEventKey, string>> = {};
    const target: Partial<Record<FocusEventKey, EventTarget>> = {};

    const isCordova: boolean = typeof GLOBAL.cordova !== 'undefined';

    if (isCordova) {
        type.focus = 'resume';
        target.focus = topDocument;
    } else if (PlatformKit.os.name === 'ios') {
        if (PlatformKit.compareVersion(PlatformKit.os.version, '8.0') >= 0) {
            type.visibilitychange = 'visibilitychange';
            target.visibilitychange = topDocument;
        } else {
            type.focus = 'pageshow';
            target.focus = top;
        }
    } else {
        type.focus = 'focus';
        type.visibilitychange = 'visibilitychange';
        target.focus = top;
        target.visibilitychange = topDocument;
    }

    return {type: type, target: target};
}

function bindFocusRefresh(refresh: () => void): () => void {
    const config: FocusEventConfig = resolveFocusEventConfig();
    const bound: Array<{ target: EventTarget, type: string, handler: () => void }> = [];
    const keys: FocusEventKey[] = ['focus', 'visibilitychange'];

    for (let i: number = 0; i < keys.length; i++) {
        const key: FocusEventKey = keys[i];
        const type: string | undefined = config.type[key];
        const target: EventTarget | undefined = config.target[key];

        if (typeof type === 'undefined' || typeof target === 'undefined') continue;

        const handler: () => void = function (): void {
            if (key === 'visibilitychange' && (target as Document).visibilityState !== 'visible') return;

            refresh();
        };

        target.addEventListener(type, handler);
        bound.push({target: target, type: type, handler: handler});
    }

    return function (): void {
        for (let i: number = 0; i < bound.length; i++) bound[i].target.removeEventListener(bound[i].type, bound[i].handler);
    };
}

function subscribeState(type: PermissionType, callback: PermissionSubscriber): PermissionUnsubscribe {
    let active: boolean = true;
    let last: PermissionState | undefined = undefined;

    function emit(state: PermissionState): void {
        if (!active || state === last) return;

        last = state;
        callback(state);
    }

    // A sensor has no PermissionStatus, and a re-check would call requestPermission() again
    if (isSensor(type)) {
        checkState(type).then(emit);

        return function (): void {
            active = false;
        };
    }

    const permissions: Permissions | undefined = PERMISSIONS;
    let status: PermissionStatus | undefined = undefined;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;

    function onStatusChange(): void {
        if (typeof status !== 'undefined') emit(toPermissionState(status.state));
    }

    function refresh(): void {
        if (!active) return;
        if (typeof timer !== 'undefined') clearTimeout(timer);

        timer = setTimeout(function (): void {
            timer = undefined;

            if (active) checkState(type).then(emit);
        }, FOCUS_REFRESH_DEBOUNCE);
    }

    function readFallback(): void {
        if (active) readWithoutQuery(type).then(emit);
    }

    const unbindFocus: () => void = bindFocusRefresh(refresh);

    if (typeof permissions === 'undefined') {
        readFallback();
    } else {
        try {
            permissions
                .query(toDescriptor(type))
                .then(function (s: PermissionStatus): void {
                    if (!active) return;

                    status = s;

                    try {
                        s.addEventListener('change', onStatusChange);
                    } catch (_: unknown) {
                    }

                    emit(toPermissionState(s.state));
                }, readFallback);
        } catch (_: unknown) {
            readFallback();
        }
    }

    return function unsubscribe(): void {
        active = false;

        if (typeof timer !== 'undefined') clearTimeout(timer);
        if (typeof status !== 'undefined') status.removeEventListener('change', onStatusChange);

        unbindFocus();
    };
}

const PermissionKit: PermissionKitInstance = {
    Type: PermissionType,
    State: PermissionState,
    version: packageJSON.version,

    get supported(): boolean {
        return typeof PERMISSIONS !== 'undefined';
    },

    request: requestState,
    check: checkState,
    subscribe: subscribeState,
}

export default PermissionKit;
