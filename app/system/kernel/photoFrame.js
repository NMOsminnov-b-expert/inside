export function photoFrame(tile, image) {
    if (!tile?.width || !tile.height || !image.width || !image.height)
        return null;
    if (tile.top + tile.height <= 0 || tile.top >= window.innerHeight ||
        tile.left + tile.width <= 0 || tile.left >= window.innerWidth)
        return null;
    const x = tile.left + tile.width / 2 - image.left - image.width / 2;
    const y = tile.top + tile.height / 2 - image.top - image.height / 2;
    const scale = Math.max(tile.width / image.width, tile.height / image.height);
    const crop = (side, target) => Math.max(0, (side - target / scale) / 2);
    return {
        transform: `translate(${x}px, ${y}px) scale(${scale})`,
        clipPath: `inset(${crop(image.height, tile.height)}px ${crop(image.width, tile.width)}px)`,
    };
}
export function takePhotoFrame(img) {
    const style = getComputedStyle(img);
    const frame = { transform: style.transform || 'none', clipPath: style.clipPath === 'none' ? 'inset(0px)' : style.clipPath || 'inset(0px)' };
    img.getAnimations?.().forEach((a) => a.cancel());
    img.style.transform = '';
    return frame;
}
