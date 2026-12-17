export const MAX_LEARNER_PHOTO_CHARS = 280_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      }
    };
    reader.onerror = () => reject(new Error('เกิดข้อผิดพลาดในการอ่านไฟล์รูปภาพ'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไฟล์ภาพไม่สมบูรณ์หรือไม่สามารถแสดงผลได้'));
    img.src = src;
  });
}

export function isJpgFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg') return true;
  if (!mime && (name.endsWith('.jpg') || name.endsWith('.jpeg'))) return true;
  return false;
}

export async function processLearnerJpgUpload(file: File): Promise<string> {
  if (!isJpgFile(file)) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพนามสกุล .JPG หรือ .JPEG เท่านั้น');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('ไฟล์รูปภาพมีขนาดใหญ่เกิน 15 MB กรุณาย่อขนาดก่อนอัปโหลด');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawDataUrl);

  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('ไม่สามารถอ่านขนาดภาพได้ กรุณาเลือกไฟล์ JPG ใหม่');
  }

  const dimensionSteps = [360, 280, 220];
  const qualitySteps = [0.84, 0.72, 0.6, 0.48];

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of qualitySteps) {
      const encoded = canvas.toDataURL('image/jpeg', quality);
      if (
        encoded.length <= MAX_LEARNER_PHOTO_CHARS &&
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(encoded)
      ) {
        return encoded;
      }
    }
  }

  throw new Error('ไม่สามารถบีบอัดรูปภาพให้เหมาะสำหรับจัดเก็บได้ กรุณาใช้ภาพที่มีขนาดเล็กลง');
}
