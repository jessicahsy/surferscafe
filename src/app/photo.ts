const SIZE = 400;
// The script saves each photo in one cell of the sheet, which holds at most 50,000 characters.
const MAX_LENGTH = 50_000;

/** Crops a photo to a square, as the menu shows it, and shrinks it to a small JPEG data URL. */
export async function shrinkPhoto(file: File): Promise<string> {
  const address = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = address;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');

    // A JPEG has no transparency, so a cut-out picture would turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, SIZE, SIZE);

    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE
    );

    for (let quality = 0.8; quality > 0.05; quality -= 0.1) {
      const photo = canvas.toDataURL('image/jpeg', quality);
      if (photo.length <= MAX_LENGTH) return photo;
    }
    throw new Error('The photo is too large');
  } finally {
    URL.revokeObjectURL(address);
  }
}
