// Diambil dari Thermal Studio (MIT): cetak USB dan RawBT.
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
