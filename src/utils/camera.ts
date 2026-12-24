import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function captureNativeLeafPhoto(
  mode: 'camera' | 'gallery' | 'prompt' = 'camera'
): Promise<File | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  const source =
    mode === 'camera'
      ? CameraSource.Camera
      : mode === 'gallery'
        ? CameraSource.Photos
        : CameraSource.Prompt;

  try {
    const photo = await Camera.getPhoto({
      quality: 85,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source,
      correctOrientation: true,
      width: 1280,
      promptLabelHeader: 'Ambil Foto Daun',
      promptLabelPhoto: 'Pilih dari Galeri',
      promptLabelPicture: 'Buka Kamera',
      promptLabelCancel: 'Batal',
    });

    if (!photo.dataUrl) {
      return null;
    }

    const res = await fetch(photo.dataUrl);
    const blob = await res.blob();
    const ext = photo.format || 'jpeg';
    const mime = blob.type || `image/${ext}`;
    return new File([blob], `agrivision_leaf_${Date.now()}.${ext}`, { type: mime });
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('cancel') || msg.includes('user cancelled')) {
      return null;
    }
    throw err;
  }
}
