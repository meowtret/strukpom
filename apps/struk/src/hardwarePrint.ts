export interface HardwareCapabilities {
  webSerial: boolean;
  webBluetooth: boolean;
  webUsb: boolean;
  isAndroid: boolean;
}

export function detectHardwareCapabilities(): HardwareCapabilities {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, unknown>) : {};
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  return {
    webSerial: 'serial' in nav,
    webBluetooth: 'bluetooth' in nav,
    webUsb: 'usb' in nav,
    isAndroid: /Android/i.test(ua),
  };
}

interface SerialPortLike {
  open(opts: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

export async function printViaWebSerial(bytes: Uint8Array, baudRate = 9600): Promise<void> {
  const serial = (navigator as unknown as { serial?: { requestPort(): Promise<SerialPortLike> } }).serial;
  if (!serial) {
    throw new Error('Web Serial API is not supported in this browser. Use Chromium (Chrome / Edge).');
  }
  const port = await serial.requestPort();
  await port.open({ baudRate });
  if (!port.writable) {
    await port.close();
    throw new Error('Printer serial port is not writable.');
  }
  const writer = port.writable.getWriter();
  try {
    const chunkSize = 512;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      await writer.write(bytes.subarray(i, i + chunkSize));
    }
  } finally {
    writer.releaseLock();
    await port.close();
  }
}

const BLE_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

export async function printViaWebBluetooth(bytes: Uint8Array): Promise<void> {
  const bt = (
    navigator as unknown as {
      bluetooth?: {
        requestDevice(opts: {
          acceptAllDevices?: boolean;
          optionalServices: string[];
        }): Promise<{
          gatt?: {
            connect(): Promise<{
              getPrimaryServices(): Promise<
                Array<{
                  getCharacteristics(): Promise<
                    Array<{
                      properties: { write?: boolean; writeWithoutResponse?: boolean };
                      writeValueWithoutResponse?(data: BufferSource): Promise<void>;
                      writeValue?(data: BufferSource): Promise<void>;
                    }>
                  >;
                }>
              >;
              disconnect(): void;
            }>;
          };
        }>;
      };
    }
  ).bluetooth;

  if (!bt) {
    throw new Error('Web Bluetooth API is not supported in this browser.');
  }

  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_SERVICES,
  });
  const server = await device.gatt?.connect();
  if (!server) {
    throw new Error('Could not connect to BLE printer GATT server.');
  }

  try {
    const services = await server.getPrimaryServices();
    let writableChar = null;
    for (const svc of services) {
      const chars = await svc.getCharacteristics();
      const found = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (found) {
        writableChar = found;
        break;
      }
    }
    if (!writableChar) {
      throw new Error('No writable GATT characteristic found on this Bluetooth printer.');
    }

    const chunkSize = 100;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (writableChar.properties.writeWithoutResponse && writableChar.writeValueWithoutResponse) {
        await writableChar.writeValueWithoutResponse(chunk);
      } else if (writableChar.writeValue) {
        await writableChar.writeValue(chunk);
      }
    }
  } finally {
    server.disconnect();
  }
}

export async function printViaWebUsb(bytes: Uint8Array): Promise<void> {
  const usb = (
    navigator as unknown as {
      usb?: {
        requestDevice(opts: { filters: Array<{ classCode?: number }> }): Promise<{
          open(): Promise<void>;
          close(): Promise<void>;
          selectConfiguration(num: number): Promise<void>;
          claimInterface(num: number): Promise<void>;
          configuration: {
            interfaces: Array<{
              interfaceNumber: number;
              alternates: Array<{
                endpoints: Array<{ direction: string; type: string; endpointNumber: number }>;
              }>;
            }>;
          } | null;
          transferOut(ep: number, data: BufferSource): Promise<unknown>;
        }>;
      };
    }
  ).usb;

  if (!usb) {
    throw new Error('WebUSB API is not supported in this browser.');
  }

  const device = await usb.requestDevice({ filters: [{ classCode: 7 }] });
  await device.open();
  await device.selectConfiguration(1);
  const iface = device.configuration?.interfaces[0];
  if (!iface) {
    await device.close();
    throw new Error('No USB printer interface available.');
  }
  await device.claimInterface(iface.interfaceNumber);
  const outEndpoint = iface.alternates[0]?.endpoints.find(
    (e) => e.direction === 'out' && e.type === 'bulk',
  );
  if (!outEndpoint) {
    await device.close();
    throw new Error('No bulk OUT endpoint found on USB printer.');
  }
  try {
    await device.transferOut(outEndpoint.endpointNumber, bytes.slice());
  } finally {
    await device.close();
  }
}

export function openRawBtAndroid(bytes: Uint8Array): void {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  window.location.href = `rawbt:base64,${base64}`;
}
