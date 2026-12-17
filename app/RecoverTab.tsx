import React, { useState } from "react";
import { isLegacyShard, reconstructString, ShardError, shardPayload } from "./helpers/secureshards";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import ShardPrint from "./ShardPrint";
import jsQR from "jsqr";

type PdfJsModule = typeof import("pdfjs-dist");
let pdfJsModulePromise: Promise<PdfJsModule> | null = null;

type RecoveryDiagnostics = {
  duplicatesIgnored: number;
  filesSelected: number;
  pdfFiles: number;
  pngFiles: number;
  qrDecoded: number;
  qrFailed: number;
  supportedFiles: number;
  txtFiles: number;
  uniqueShards: number;
  unsupportedFiles: number;
};

const initialDiagnostics: RecoveryDiagnostics = {
  duplicatesIgnored: 0,
  filesSelected: 0,
  pdfFiles: 0,
  pngFiles: 0,
  qrDecoded: 0,
  qrFailed: 0,
  supportedFiles: 0,
  txtFiles: 0,
  uniqueShards: 0,
  unsupportedFiles: 0,
};

export default function RecoverTab() {
  const [recovering, setRecovering] = useState(false);
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveredSecret, setRecoveredSecret] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<FileList | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [diagnostics, setDiagnostics] = useState<RecoveryDiagnostics | null>(null);
  const [fieldErrors, setFieldErrors] = useState({
    files: false,
    password: false,
  });

  const handleFileUpload = (files: FileList) => {
    if (recovering) return;
    setUploadedFiles(files.length ? files : null);
    setRecoveredSecret("");
    setDiagnostics(null);
    setSuccessMessage("");
    setErrorMessage("");
  };

  const loadPdfJsModule = async () => {
    if (!pdfJsModulePromise) {
      // The unminified bundle's internal webpack globals collide with Next dev builds.
      pdfJsModulePromise = import("pdfjs-dist/build/pdf.min.mjs").then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(
          new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
          { type: "module" },
        );
        return pdfjs;
      });
    }
    return pdfJsModulePromise;
  };

  const handleRecovery = async () => {
    setDiagnostics(null);
    setRecoveredSecret("");
    setSuccessMessage("");
    setErrorMessage("");

    setFieldErrors({
      files: !uploadedFiles,
      password: !password.trim(),
    });

    if (!password.trim()) {
      setErrorMessage("Enter the password you used when generating these shards.");
      setSuccessMessage("");
      return;
    }

    if (!uploadedFiles) {
      setErrorMessage("Upload shard files to continue.");
      setSuccessMessage("");
      return;
    }

    const shardSet = new Set<string>();
    const nextDiagnostics: RecoveryDiagnostics = {
      ...initialDiagnostics,
      filesSelected: uploadedFiles.length,
    };

    const addShard = (value: string | null, isQrSource: boolean) => {
      const normalized = value?.trim();
      if (!normalized) {
        if (isQrSource) {
          nextDiagnostics.qrFailed += 1;
        }
        return;
      }

      if (shardSet.has(normalized)) {
        nextDiagnostics.duplicatesIgnored += 1;
        return;
      }

      shardSet.add(normalized);
      if (isQrSource) {
        nextDiagnostics.qrDecoded += 1;
      }
    };

    try {
      setRecovering(true);
      for (let i = 0; i < uploadedFiles.length; i++) {
        const file = uploadedFiles[i];
        const fileName = file.name.toLowerCase();

        if (fileName.endsWith(".txt")) {
          nextDiagnostics.supportedFiles += 1;
          nextDiagnostics.txtFiles += 1;
          if (fileName !== "recovery-pack-readme.txt") addShard(shardPayload(await file.text()), false);
          continue;
        }

        if (fileName.endsWith(".png")) {
          nextDiagnostics.supportedFiles += 1;
          nextDiagnostics.pngFiles += 1;
          addShard(await decodeQRFromArrayBuffer(await file.arrayBuffer()), true);
          continue;
        }

        if (fileName.endsWith(".pdf")) {
          nextDiagnostics.supportedFiles += 1;
          nextDiagnostics.pdfFiles += 1;
          addShard(await decodeQRFromPdfFile(file), true);
          continue;
        }

        nextDiagnostics.unsupportedFiles += 1;
      }

      nextDiagnostics.uniqueShards = shardSet.size;
      setDiagnostics(nextDiagnostics);

      if (shardSet.size === 0) {
        setErrorMessage(
          "No valid shards detected. Upload exported TXT/PNG/PDF shards and make sure QR codes are clear.",
        );
        setSuccessMessage("");
        return;
      }

      const reconstructed = await reconstructString(Array.from(shardSet), password);
      setRecoveredSecret(reconstructed);
      setErrorMessage("");
      setSuccessMessage(
        Array.from(shardSet).some(isLegacyShard)
          ? "Legacy backup. The set and threshold cannot be verified. Check the recovered text carefully."
          : "Secret recovered. The set and recovery threshold were verified.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ShardError
          ? error.message
          : "Recovery failed. Check your password and make sure the files are intact.",
      );
      setSuccessMessage("");
    } finally {
      setRecovering(false);
    }
  };

  const decodeQRFromArrayBuffer = async (buffer: ArrayBuffer) => {
    const blob = new Blob([buffer], { type: "image/png" });
    const url = URL.createObjectURL(blob);
    try {
      return await decodeQRFromImageUrl(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const decodeQRFromImageUrl = async (url: string) => {
    const img = new Image();
    img.src = url;

    return new Promise<string | null>((resolve) => {
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");

        if (!context) {
          resolve(null);
          return;
        }

        canvas.width = img.width;
        canvas.height = img.height;
        context.drawImage(img, 0, 0, img.width, img.height);
        const imageData = context.getImageData(0, 0, img.width, img.height);
        resolve(decodeQrFromImageData(imageData, img.width, img.height));
      };

      img.onerror = () => resolve(null);
    });
  };

  const decodeQrFromImageData = (imageData: ImageData, width: number, height: number) => {
    const attempts: Array<"attemptBoth" | "dontInvert" | "onlyInvert"> = [
      "attemptBoth",
      "dontInvert",
      "onlyInvert",
    ];

    for (const inversionAttempts of attempts) {
      const code = jsQR(imageData.data, width, height, { inversionAttempts });
      if (code?.data) {
        return code.data;
      }
    }

    return null;
  };

  const decodeQrFromCanvas = (canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) => {
    const fullImage = context.getImageData(0, 0, canvas.width, canvas.height);
    const directDecode = decodeQrFromImageData(fullImage, canvas.width, canvas.height);
    if (directDecode) {
      return directDecode;
    }

    const regionSize = Math.floor(canvas.width * 0.62);
    const regionX = Math.max(0, Math.floor((canvas.width - regionSize) / 2));
    const candidateYOffsets = [0.28, 0.34, 0.4];

    for (const offset of candidateYOffsets) {
      const regionY = Math.max(0, Math.floor(canvas.height * offset));
      const safeRegionHeight = Math.min(regionSize, canvas.height - regionY);
      if (safeRegionHeight <= 0) {
        continue;
      }

      const regionImage = context.getImageData(regionX, regionY, regionSize, safeRegionHeight);
      const regionDecode = decodeQrFromImageData(regionImage, regionSize, safeRegionHeight);
      if (regionDecode) {
        return regionDecode;
      }
    }

    return null;
  };

  const decodeQRFromPdfFile = async (file: File) => {
    const pdfjs = await loadPdfJsModule();
    const data = new Uint8Array(await file.arrayBuffer());
    const loadingTask = pdfjs.getDocument({ data });
    const pdfDocument = await loadingTask.promise;

    try {
      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
        const page = await pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 4 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const context = canvas.getContext("2d");
        if (!context) {
          continue;
        }

        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const qrData = decodeQrFromCanvas(canvas, context);
        if (qrData) {
          return qrData;
        }
      }

      return null;
    } finally {
      await pdfDocument.destroy();
    }
  };

  return (
    <section className="sheet recover">
      <div className="panel">
        <p className="intro">Combine shards from the same backup.</p>
        <label htmlFor="password-recover">Password</label>
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            id="password-recover"
            disabled={recovering}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={fieldErrors.password && !password.trim()}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your original password"
          />
          <button
            className="eye"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? <EyeSlashIcon /> : <EyeIcon />}
          </button>
        </div>
        <label htmlFor="file-upload">Shard files</label>
        <div
          className={`drop ${isDragging ? "drag" : ""} ${fieldErrors.files && !uploadedFiles ? "invalid" : ""}`}
          onDragEnter={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            setIsDragging(false);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            handleFileUpload(event.dataTransfer.files);
          }}
        >
          <input
            type="file"
            id="file-upload"
            disabled={recovering}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onChange={(event) => handleFileUpload(event.target.files!)}
            multiple
            accept=".txt,.png,.pdf"
          />
          Drop your shards here or <strong>choose files</strong>
          <p className="hint">TXT, PNG or PDF</p>
        </div>
        <p className="hint">
          Use different shard numbers from one set. Older backups cannot verify the threshold.
        </p>
        <button className="primary" disabled={recovering} onClick={handleRecovery}>
          {recovering ? "Recovering…" : "Recover secret"}
        </button>
        {errorMessage && <p role="alert">{errorMessage}</p>}
        {successMessage && <p role="status">{successMessage}</p>}
        {recoveredSecret && (
          <div className="note">
            <strong>Recovered secret</strong>
            <p className="whitespace-pre-wrap break-all select-all">{recoveredSecret}</p>
          </div>
        )}
      </div>
      <aside>
        <h2>{uploadedFiles ? `${uploadedFiles.length} selected` : "Which files do I need?"}</h2>
        {uploadedFiles && (
          <ul className="hint break-all">
            {Array.from(uploadedFiles).map((file, i) => (
              <li key={i}>{file.name}</li>
            ))}
          </ul>
        )}
        {!uploadedFiles && (
          <>
            <p>Look for the threshold in your ZIP’s recovery instructions.</p>
            <ShardPrint total={3} required={2} />
            <p>
              <strong>Example</strong> · For a 2 of 3 backup, choose any two different shard numbers.
            </p>
            <p>TXT, PNG and PDF versions of the same shard count only once.</p>
          </>
        )}
        {diagnostics && (
          <details className="hint">
            <summary>Recovery diagnostics</summary>
            <div className="grid sm:grid-cols-2">
              <p>Unique shards: {diagnostics.uniqueShards}</p>
              <p>Duplicates ignored: {diagnostics.duplicatesIgnored}</p>
              <p>Files selected: {diagnostics.filesSelected}</p>
              <p>Supported files parsed: {diagnostics.supportedFiles}</p>
              <p>Unsupported files ignored: {diagnostics.unsupportedFiles}</p>
              <p>TXT parsed: {diagnostics.txtFiles}</p>
              <p>PNG parsed: {diagnostics.pngFiles}</p>
              <p>PDF parsed: {diagnostics.pdfFiles}</p>
              <p>QR decoded: {diagnostics.qrDecoded}</p>
              <p>QR decode failures: {diagnostics.qrFailed}</p>
            </div>
          </details>
        )}
      </aside>
    </section>
  );
}
