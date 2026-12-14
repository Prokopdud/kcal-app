/* Zmenšení v prohlížeči (canvas smaže EXIF) a nahrání do privátního bucketu. */
(function (root) {
  function blobOf(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
  }

  async function resize(file, maxEdge) {
    const edge = maxEdge || 1080;
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
    if (bitmap.close) bitmap.close();
    let blob = await blobOf(canvas, 'image/webp', 0.82);
    let contentType = 'image/webp';
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await blobOf(canvas, 'image/jpeg', 0.86);
      contentType = 'image/jpeg';
      ext = 'jpg';
    }
    if (!blob) throw new Error('resize');
    return { blob, width, height, contentType, ext };
  }

  async function upload(client, userId, takenOn, pose, id, file) {
    const img = await resize(file, 1080);
    const path = `${userId}/${takenOn}/${pose}-${id}.${img.ext}`;
    const up = await client.storage.from('progress-photos').upload(path, img.blob, {
      contentType: img.contentType,
      upsert: false,
    });
    if (up.error) throw up.error;
    return { path, width: img.width, height: img.height };
  }

  async function signedUrl(client, path) {
    const { data, error } = await client.storage.from('progress-photos').createSignedUrl(path, 600);
    if (error) throw error;
    return data.signedUrl;
  }

  root.FitkoPhotos = { resize, upload, signedUrl };
})(typeof globalThis !== 'undefined' ? globalThis : this);
