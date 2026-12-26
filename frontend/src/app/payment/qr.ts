import { correction, generate } from 'lean-qr';

/** A PNG picture of the QR code. PNG, because phones can save it and UPI apps can open it.
 *  Empty if the browser cannot draw it: people can still copy the UPI ID. */
export function qrPicture(link: string): string {
  try {
    return generate(link, { minCorrectionLevel: correction.M }).toDataURL({
      off: [255, 255, 255, 255], // the default is transparent: black on black in a dark photo app
      scale: 16,
    });
  } catch {
    return '';
  }
}
