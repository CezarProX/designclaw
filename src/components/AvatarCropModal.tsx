import { useState, useCallback, useRef } from 'react';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { Check, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropModalProps {
  readonly imageSrc: string;
  readonly onCrop: (blob: Blob) => void;
  readonly onClose: () => void;
}

async function getCroppedBlob(src: string, crop: Area): Promise<Blob> {
  const image = new Image();
  if (!src.startsWith('data:')) {
    image.crossOrigin = 'anonymous';
  }
  await new Promise<void>((resolve) => {
    image.onload = () => resolve();
    image.src = src;
  });

  const canvas = document.createElement('canvas');
  const size = 512;
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(
    image,
    crop.x, crop.y, crop.width, crop.height,
    0, 0, size, size,
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob!), 'image/jpeg', 0.8);
  });
}

export function AvatarCropModal({ imageSrc, onCrop, onClose }: AvatarCropModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [closing, setClosing] = useState(false);
  const pendingBlob = useRef<Blob | null>(null);

  const onCropComplete = useCallback((_: Area, croppedAreaPixels: Area) => {
    setCroppedArea(croppedAreaPixels);
  }, []);

  const handleSave = async () => {
    if (!croppedArea || closing) return;
    const blob = await getCroppedBlob(imageSrc, croppedArea);
    pendingBlob.current = blob;
    setClosing(true);
  };

  const handleClose = () => {
    if (closing) return;
    setClosing(true);
  };

  const handleExitComplete = () => {
    if (!closing) return;
    if (pendingBlob.current) {
      onCrop(pendingBlob.current);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm ${closing ? 'crop-backdrop-exit' : 'crop-backdrop-enter'}`}
        onClick={handleClose}
      />

      {/* Modal */}
      <div
        className={`relative w-full max-w-sm mx-4 overflow-hidden rounded-2xl bg-white ${closing ? 'crop-modal-exit' : 'crop-modal-enter'}`}
        onAnimationEnd={closing ? handleExitComplete : undefined}
      >
        {/* Crop area */}
        <div className="relative h-80 bg-zinc-950">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            style={{
              cropAreaStyle: {
                border: '2px solid rgba(255,255,255,0.3)',
                boxShadow: 'none',
              },
            }}
          />
        </div>

        {/* Controls */}
        <div className="px-5 py-4 space-y-4">
          {/* Zoom */}
          <div className="flex items-center gap-3">
            <ZoomOut className="h-3 w-3 text-gray-300 shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 h-0.5 appearance-none rounded-full bg-gray-200 outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-zinc-900 [&::-webkit-slider-thumb]:cursor-pointer"
            />
            <ZoomIn className="h-3 w-3 text-gray-300 shrink-0" />
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            <button
              onClick={handleClose}
              disabled={closing}
              className="flex-1 rounded-xl py-2 text-xs font-medium tracking-tight text-gray-500 transition-colors hover:text-gray-900 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={closing}
              className={`flex-1 rounded-xl py-2 text-xs font-medium tracking-tight text-white transition-all active:scale-[0.98] ${
                closing
                  ? 'bg-emerald-500'
                  : 'bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              {closing ? (
                <Check className="mx-auto h-3.5 w-3.5" strokeWidth={2.5} />
              ) : (
                'Save'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
