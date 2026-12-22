import { NOTIFY_CHARACTERISTIC_UUID, SERVICE_UUID, type BleTransport } from './board';

/** Web Bluetooth API 実装（Chrome）。実機でのみ検証可能。 */
export class WebBluetoothTransport implements BleTransport {
  private device: BluetoothDevice | null = null;
  private characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  private handler: ((ev: Event) => void) | null = null;
  private disconnectedHandler: (() => void) | null = null;

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async connect(onNotify: (bytes: ArrayLike<number>) => void, onDisconnected: () => void): Promise<void> {
    if (!WebBluetoothTransport.isSupported()) throw new Error('このブラウザは Web Bluetooth に未対応です（Chrome を使用してください）');
    this.detach();
    // 再接続時は選択済みデバイスを再利用し、ダイアログを出さない
    this.device ??= await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE_UUID] }],
    });
    const device = this.device;
    this.disconnectedHandler = onDisconnected;
    device.addEventListener('gattserverdisconnected', this.disconnectedHandler);

    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    this.characteristic = await service.getCharacteristic(NOTIFY_CHARACTERISTIC_UUID);
    this.handler = (ev) => {
      const v = (ev.target as BluetoothRemoteGATTCharacteristic).value;
      if (!v) return;
      // byteOffset/byteLength を尊重して読む
      onNotify(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    };
    this.characteristic.addEventListener('characteristicvaluechanged', this.handler);
    await this.characteristic.startNotifications();
  }

  private detach(): void {
    if (this.characteristic && this.handler) {
      this.characteristic.removeEventListener('characteristicvaluechanged', this.handler);
    }
    if (this.device && this.disconnectedHandler) {
      this.device.removeEventListener('gattserverdisconnected', this.disconnectedHandler);
    }
    this.handler = null;
    this.disconnectedHandler = null;
  }

  async disconnect(): Promise<void> {
    try {
      await this.characteristic?.stopNotifications();
    } catch {
      /* 既に切断済み */
    }
    this.detach();
    this.device?.gatt?.disconnect();
    this.device = null;
    this.characteristic = null;
  }
}
