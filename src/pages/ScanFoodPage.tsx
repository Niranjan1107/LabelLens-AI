import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  Crop,
  Loader2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { t } from '../i18n/translations';
import type { ScanReport } from '../types';

export const ScanFoodPage: React.FC = () => {
  const { language } = useAuth();
  const navigate = useNavigate();
  const copy = t(language);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [productName, setProductName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Crop & Rotate editor state
  const [cropOpen, setCropOpen] = useState(false);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [cropTopPct, setCropTopPct] = useState<number>(0);
  const [cropBottomPct, setCropBottomPct] = useState<number>(0);
  const [cropLeftPct, setCropLeftPct] = useState<number>(0);
  const [cropRightPct, setCropRightPct] = useState<number>(0);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!analyzing) {
      setStageIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev < copy.scanner.stages.length - 1 ? prev + 1 : prev));
    }, 1150);
    return () => clearInterval(timer);
  }, [analyzing, copy.scanner.stages.length]);

  const handleFilePicked = (file: File) => {
    setError('');
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setError('Unsupported file format. Please choose a JPG, JPEG, or PNG image.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image size exceeds the 8 MB limit. Please upload a smaller image.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setOriginalFile(file);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setRotationDeg(0);
    setCropTopPct(0);
    setCropBottomPct(0);
    setCropLeftPct(0);
    setCropRightPct(0);
    setCropOpen(false);
  };

  const clearSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setOriginalFile(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setCropOpen(false);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const renderEditedImageFile = async (
    sourceFile: File,
    rotDeg: number,
    topPct: number,
    bottomPct: number,
    leftPct: number,
    rightPct: number
  ): Promise<File> => {
    const objectUrl = URL.createObjectURL(sourceFile);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image for editing.'));
        el.src = objectUrl;
      });

      const normalizedRot = ((rotDeg % 360) + 360) % 360;
      const swapDims = normalizedRot === 90 || normalizedRot === 270;
      const rotW = swapDims ? img.naturalHeight : img.naturalWidth;
      const rotH = swapDims ? img.naturalWidth : img.naturalHeight;

      // Step 1: draw rotated image onto temp canvas
      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rCtx = rotCanvas.getContext('2d');
      if (!rCtx) throw new Error('Canvas unavailable.');
      rCtx.translate(rotW / 2, rotH / 2);
      rCtx.rotate((normalizedRot * Math.PI) / 180);
      rCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      // Step 2: crop out margins
      const sx = Math.round((leftPct / 100) * rotW);
      const sy = Math.round((topPct / 100) * rotH);
      const sw = Math.max(40, Math.round(rotW * (1 - (leftPct + rightPct) / 100)));
      const sh = Math.max(40, Math.round(rotH * (1 - (topPct + bottomPct) / 100)));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = sw;
      outCanvas.height = sh;
      const oCtx = outCanvas.getContext('2d');
      if (!oCtx) throw new Error('Canvas unavailable.');
      oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to export cropped label image.'))),
          'image/jpeg',
          0.92
        );
      });

      return new File([blob], `edited_${sourceFile.name.replace(/\.[^.]+$/, '')}.jpg`, {
        type: 'image/jpeg',
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const applyTransform = async (
    nextRot: number,
    nextTop = cropTopPct,
    nextBottom = cropBottomPct,
    nextLeft = cropLeftPct,
    nextRight = cropRightPct
  ) => {
    if (!originalFile) return;
    try {
      const edited = await renderEditedImageFile(
        originalFile,
        nextRot,
        nextTop,
        nextBottom,
        nextLeft,
        nextRight
      );
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(edited);
      setPreviewUrl(URL.createObjectURL(edited));
      setRotationDeg(nextRot);
      setCropTopPct(nextTop);
      setCropBottomPct(nextBottom);
      setCropLeftPct(nextLeft);
      setCropRightPct(nextRight);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to transform image.');
    }
  };

  const resetEdits = () => {
    if (!originalFile) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(originalFile);
    setPreviewUrl(URL.createObjectURL(originalFile));
    setRotationDeg(0);
    setCropTopPct(0);
    setCropBottomPct(0);
    setCropLeftPct(0);
    setCropRightPct(0);
  };

  const openCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera capture is unavailable on this browser. Please upload an image file.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setError('Camera access was denied or unavailable. Please browse and upload an image file.');
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const captured = new File([blob], `label_capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
          handleFilePicked(captured);
          closeCamera();
        }
      },
      'image/jpeg',
      0.92
    );
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setError('');
    setAnalyzing(true);

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      if (productName.trim()) formData.append('productName', productName.trim());
      if (barcode.trim()) formData.append('barcode', barcode.trim());

      const result = await apiRequest<ScanReport>('/api/scans/analyze', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });

      navigate(`/results/${result.scan_id}`, { state: { report: result } });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not extract ingredients from this image. Please upload a clearer label photo.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#17251E]">{copy.scanner.title}</h1>
        <p className="mt-1.5 text-sm text-[#52635B] max-w-2xl">{copy.scanner.subtitle}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 flex items-start justify-between gap-4"
        >
          <div className="text-sm text-[#B91C1C]">
            <p className="font-semibold">Label Analysis Notice</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            className="p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-lg"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Main Upload, Crop/Rotate & Preview Area */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3EAE4] p-6 sm:p-8">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFilePicked(f);
            }}
          />

          {cameraOpen ? (
            <div className="space-y-4">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-3 px-4 min-h-[46px]"
                >
                  <Camera className="w-4 h-4" />
                  <span>{copy.scanner.snapBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={closeCamera}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4DFD7] bg-white text-[#17251E] font-medium text-sm py-3 px-4 min-h-[46px]"
                >
                  {copy.scanner.cancelCamBtn}
                </button>
              </div>
            </div>
          ) : !previewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFilePicked(f);
              }}
              className={`rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors ${
                dragActive ? 'border-[#176B45] bg-[#EEF5F0]' : 'border-[#D4DFD7] bg-[#FCFDFB]'
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-[#EEF5F0] text-[#176B45] flex items-center justify-center mx-auto mb-4">
                <Upload className="w-7 h-7" />
              </div>
              <p className="font-display text-lg font-bold text-[#17251E]">{copy.scanner.dropTitle}</p>
              <p className="mt-1 text-xs text-[#52635B]">{copy.scanner.dropSub}</p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm px-5 py-2.5 transition-colors min-h-[44px]"
                >
                  <Upload className="w-4 h-4" />
                  <span>{copy.scanner.browseBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void openCamera()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-[#17251E] font-medium text-sm px-5 py-2.5 transition-colors min-h-[44px]"
                >
                  <Camera className="w-4 h-4 text-[#176B45]" />
                  <span>{copy.scanner.cameraBtn}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Image Preview + Quick Toolbar */}
              <div className="relative rounded-2xl overflow-hidden border border-[#E3EAE4] bg-[#F8FAF5]">
                <img
                  src={previewUrl}
                  alt="Uploaded food label preview"
                  className="w-full max-h-[380px] object-contain mx-auto"
                />
                {!analyzing && (
                  <div className="p-3 bg-white/95 border-t border-[#E3EAE4] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void applyTransform(rotationDeg - 90)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] px-3 py-1.5 text-xs font-semibold text-[#17251E]"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#176B45]" />
                        <span>Rotate Left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyTransform(rotationDeg + 90)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] px-3 py-1.5 text-xs font-semibold text-[#17251E]"
                      >
                        <RotateCw className="w-3.5 h-3.5 text-[#176B45]" />
                        <span>Rotate Right</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropOpen((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          cropOpen
                            ? 'border-[#176B45] bg-[#EEF5F0] text-[#176B45]'
                            : 'border-[#D4DFD7] bg-white hover:bg-[#F1F6F1] text-[#17251E]'
                        }`}
                      >
                        <Crop className="w-3.5 h-3.5" />
                        <span>Crop Frame</span>
                      </button>
                      {(rotationDeg !== 0 ||
                        cropTopPct > 0 ||
                        cropBottomPct > 0 ||
                        cropLeftPct > 0 ||
                        cropRightPct > 0) && (
                        <button
                          type="button"
                          onClick={resetEdits}
                          className="text-xs font-semibold text-[#52635B] hover:text-[#17251E] px-2"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={clearSelection}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{copy.scanner.removeBtn}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Interactive Crop Trim Controls */}
              {cropOpen && !analyzing && (
                <div className="rounded-xl border border-[#DCE6DE] bg-[#F8FAF5] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#17251E]">
                      Trim margins to focus tightly on the ingredient & nutrition panel
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void applyTransform(rotationDeg, 15, 15, 10, 10)}
                        className="text-[11px] font-semibold text-[#176B45] hover:underline"
                      >
                        Center Focus
                      </button>
                      <button
                        type="button"
                        onClick={() => void applyTransform(rotationDeg, 0, 0, 0, 0)}
                        className="text-[11px] font-semibold text-[#52635B] hover:underline"
                      >
                        Full Image
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      { label: 'Top Trim', val: cropTopPct, set: setCropTopPct },
                      { label: 'Bottom Trim', val: cropBottomPct, set: setCropBottomPct },
                      { label: 'Left Trim', val: cropLeftPct, set: setCropLeftPct },
                      { label: 'Right Trim', val: cropRightPct, set: setCropRightPct },
                    ].map((ctrl) => (
                      <label key={ctrl.label} className="space-y-1">
                        <span className="flex justify-between text-[11px] font-medium text-[#52635B] tabular-nums">
                          <span>{ctrl.label}</span>
                          <span>{ctrl.val}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={35}
                          step={5}
                          value={ctrl.val}
                          onChange={(e) => ctrl.set(Number(e.target.value))}
                          className="w-full accent-[#176B45]"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        void applyTransform(
                          rotationDeg,
                          cropTopPct,
                          cropBottomPct,
                          cropLeftPct,
                          cropRightPct
                        )
                      }
                      className="rounded-lg bg-[#176B45] text-white text-xs font-semibold px-4 py-2 hover:bg-[#125537]"
                    >
                      Apply Crop
                    </button>
                  </div>
                </div>
              )}

              {!analyzing ? (
                <>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="scan-pname" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                        {copy.scanner.productNameOpt}
                      </label>
                      <input
                        id="scan-pname"
                        type="text"
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        placeholder="e.g., Chocolate Oat Cookies"
                        className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label htmlFor="scan-barcode" className="block text-xs font-semibold text-[#17251E] mb-1.5">
                        {copy.scanner.barcodeOpt}
                      </label>
                      <input
                        id="scan-barcode"
                        type="text"
                        value={barcode}
                        onChange={(e) => setBarcode(e.target.value)}
                        placeholder="e.g., 8901063141117"
                        className="w-full rounded-xl border border-[#D4DFD7] bg-[#FCFDFB] px-3.5 py-2.5 font-mono text-sm min-h-[44px]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAnalyze()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#176B45] hover:bg-[#125537] text-white font-semibold text-sm py-3.5 px-6 transition-colors min-h-[48px]"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{copy.scanner.analyzeBtn}</span>
                  </button>
                </>
              ) : (
                <div className="rounded-2xl border border-[#D4DFD7] bg-[#F8FAF5] p-5 space-y-3">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-[#176B45]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing packaged food label...</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {copy.scanner.stages.map((stage, idx) => {
                      const done = idx < stageIndex;
                      const active = idx === stageIndex;
                      return (
                        <div key={stage} className="flex items-center gap-2.5 text-xs">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 tabular-nums ${
                              done
                                ? 'bg-[#16A34A] text-white'
                                : active
                                ? 'bg-[#176B45] text-white'
                                : 'bg-[#E3EAE4] text-[#52635B]'
                            }`}
                          >
                            {done ? <Check className="w-3 h-3" /> : idx + 1}
                          </span>
                          <span className={active || done ? 'text-[#17251E] font-medium' : 'text-[#52635B]'}>
                            {stage}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Side Guide Card */}
        <div className="rounded-2xl bg-white border border-[#E3EAE4] overflow-hidden space-y-0">
          <img
            src="/src/assets/images/scanner_guide_sample_1797091862895.jpg"
            alt="Example of a clear packaged food ingredients and nutrition label"
            referrerPolicy="no-referrer"
            className="w-full aspect-4/3 object-cover"
          />
          <div className="p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#17251E]">{copy.scanner.tipTitle}</h2>
            <p className="text-xs text-[#52635B] leading-relaxed">{copy.scanner.tipBody}</p>
            <div className="pt-3 border-t border-[#EEF2EE] space-y-1.5 text-xs text-[#52635B]">
              <p className="font-semibold text-[#17251E]">6-stage pipeline checks included:</p>
              <p>· Reading & normalizing food label image</p>
              <p>· Extracting ingredient list & nutrition panel</p>
              <p>· Identifying hidden sugar, fat & additive aliases</p>
              <p>· Detecting position-weighted ingredient splitting</p>
              <p>· Computing WHO/ICMR personalized health risk</p>
              <p>· Verifying label math & Open Food Facts consistency</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
