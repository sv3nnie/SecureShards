import React, { useEffect, useMemo, useState } from "react";
import { splitString } from "./helpers/secureshards";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import ShardPrint from "./ShardPrint";
import JSZip from "jszip";
import QRCode from "qrcode";
import { createShardPdfBlob, getSetId } from "./helpers/shardPdf";

type PresetKey = "starter" | "balanced" | "paranoid" | "custom";

const presetOptions: {
  key: PresetKey;
  required: number;
  title: string;
  total: number;
}[] = [
  {
    key: "starter",
    title: "Starter",
    required: 2,
    total: 3,
  },
  {
    key: "balanced",
    title: "Balanced",
    required: 3,
    total: 5,
  },
  {
    key: "paranoid",
    title: "Paranoid",
    required: 5,
    total: 7,
  },
  {
    key: "custom",
    title: "Custom",
    required: 1,
    total: 1,
  },
];

const sourceCodeUrl = "https://github.com/sv3nnie/SecureShards";
const fallbackRecoveryUrl = "https://secureshards.sv3n.me";
const passwordStrengthLabels = ["Very Weak", "Weak", "Fair", "Strong", "Very Strong"];
type ZxcvbnFn = typeof import("zxcvbn");
type ZxcvbnModule = { default: ZxcvbnFn };
let zxcvbnModulePromise: Promise<ZxcvbnModule> | null = null;

const loadZxcvbn = async () => {
  if (!zxcvbnModulePromise) {
    zxcvbnModulePromise = import("zxcvbn") as Promise<ZxcvbnModule>;
  }
  return zxcvbnModulePromise;
};

export default function GenerateTab() {
  const [secret, setSecret] = useState("");
  const [password, setPassword] = useState("");
  const [label, setLabel] = useState("");
  const [requiredShards, setRequiredShards] = useState(2);
  const [totalShards, setTotalShards] = useState(3);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [shards, setShards] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);
  const [exportFormats, setExportFormats] = useState(new Set<string>(["TXT"]));
  const [selectedPreset, setSelectedPreset] = useState<PresetKey>("starter");

  const [passwordStrength, setPasswordStrength] = useState(0);
  const [passwordFeedback, setPasswordFeedback] = useState("Use a long, unique passphrase.");
  const [exportingStep, setExportingStep] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({
    password: false,
    secret: false,
  });
  const [safetyChecklist, setSafetyChecklist] = useState({
    distributedShards: false,
    passwordStoredSeparately: false,
  });

  useEffect(() => {
    if (!password) {
      setPasswordStrength(0);
      setPasswordFeedback("Use a long, unique passphrase.");
      return;
    }

    let isCancelled = false;

    const evaluatePassword = async () => {
      const zxcvbn = await loadZxcvbn();
      if (isCancelled) {
        return;
      }

      const result = zxcvbn.default(password);
      setPasswordStrength(Math.max(0, Math.min(4, result.score)));

      const feedback = [result.feedback.warning, ...result.feedback.suggestions]
        .filter(Boolean)
        .join(" ")
        .trim();

      setPasswordFeedback(feedback || "Good choice. Keep this password separate from your shards.");
    };

    void evaluatePassword();

    return () => {
      isCancelled = true;
    };
  }, [password]);

  const canLoseShards = totalShards - requiredShards;

  const recoverySummary = useMemo(() => {
    if (requiredShards === totalShards) {
      return "Losing even one prevents recovery.";
    }

    return `You can lose ${canLoseShards}\u00a0shard${canLoseShards === 1 ? "" : "s"}.`;
  }, [canLoseShards, requiredShards, totalShards]);

  const allSafetyChecksDone = useMemo(() => Object.values(safetyChecklist).every(Boolean), [safetyChecklist]);

  const getPasswordStrengthColor = () => {
    const colors = ["bg-red-500", "bg-orange-500", "bg-yellow-500", "bg-green-400", "bg-green-500"];
    return colors[passwordStrength] || colors[0];
  };

  const handleFormatChange = (format: string) => {
    setExportFormats((prevFormats) => {
      const newFormats = new Set(prevFormats);
      if (newFormats.has(format)) {
        newFormats.delete(format);
      } else {
        newFormats.add(format);
      }
      return newFormats;
    });
  };

  const handlePresetChange = (presetKey: PresetKey) => {
    setSelectedPreset(presetKey);
    const selected = presetOptions.find((preset) => preset.key === presetKey);
    if (!selected || presetKey === "custom") {
      return;
    }
    setRequiredShards(selected.required);
    setTotalShards(selected.total);
  };

  const handleRequiredChange = (value: number) => {
    const nextRequired = Math.min(10, Math.max(1, value));
    setRequiredShards(nextRequired);
    if (nextRequired > totalShards) {
      setTotalShards(nextRequired);
    }
    setSelectedPreset("custom");
  };

  const handleTotalChange = (value: number) => {
    const nextTotal = Math.min(10, Math.max(1, value));
    setTotalShards(nextTotal);
    if (nextTotal < requiredShards) {
      setRequiredShards(nextTotal);
    }
    setSelectedPreset("custom");
  };

  const toggleSafetyChecklistItem = (key: keyof typeof safetyChecklist) => {
    setSafetyChecklist((previous) => ({
      ...previous,
      [key]: !previous[key],
    }));
  };

  const nextStep = () => {
    setFieldErrors({
      password: !password,
      secret: !secret,
    });

    // Each character must fit in the legacy shard format’s field.
    if (Array.from(secret).some((character) => character.charCodeAt(0) >= 211)) {
      setErrorMessage(
        "This shard format cannot preserve some characters in your secret. Use plain ASCII text.",
      );
      return;
    }
    if (!secret.trim() || !password.trim()) {
      setErrorMessage("Add both your secret and password before continuing.");
      return;
    }
    setExportingStep(true);
    document.querySelector(".modes")?.scrollIntoView({ block: "nearest" });
    setErrorMessage("");
  };

  const prevStep = () => {
    setExportingStep(false);
    document.querySelector(".modes")?.scrollIntoView({ block: "nearest" });
    setShards([]);
    setSuccessMessage("");
    setErrorMessage("");
  };

  const createRecoveryPackReadme = (
    fileLabel: string,
    selectedFormats: string[],
    timestamp: number,
    recoveryEntryUrl: string,
  ) => {
    const createdAt = new Date(timestamp).toISOString();

    return [
      "SecureShards Recovery Pack",
      "",
      `Label: ${fileLabel}`,
      `Threshold: ${requiredShards} of ${totalShards}`,
      `Formats in this ZIP: ${selectedFormats.join(", ")}`,
      `Created at (UTC): ${createdAt}`,
      `Recovery website: ${recoveryEntryUrl}`,
      `Source code: ${sourceCodeUrl}`,
      "",
      "Recovery instructions:",
      `1. Open ${recoveryEntryUrl}`,
      "2. Switch to the Recover tab.",
      "3. Upload enough shard files (TXT, PNG, or PDF).",
      "4. Enter your original password.",
      "5. Click Recover Secret.",
      "",
      "Safety notes:",
      "- Keep shards in separate locations.",
      "- Never store your password in the same place as all shards.",
      "- If your password is lost, recovery is impossible.",
      "",
    ].join("\n");
  };

  const getRecoveryEntryUrl = () => {
    if (typeof window === "undefined") {
      return fallbackRecoveryUrl;
    }

    const currentUrl = new URL(window.location.href);
    currentUrl.hash = "";
    currentUrl.search = "";
    return currentUrl.toString();
  };

  const exportShards = async () => {
    if (!shards.length) {
      setErrorMessage("Generate shards before exporting.");
      return;
    }

    if (exportFormats.size === 0) {
      setErrorMessage("Select at least one export format.");
      return;
    }

    if (!allSafetyChecksDone) {
      setErrorMessage("Complete all safety checks before exporting.");
      return;
    }

    setIsExporting(true);
    setErrorMessage("");

    try {
      const fileLabel = label || "shards";
      const timestamp = Date.now();
      const zip = new JSZip();
      const selectedFormats = Array.from(exportFormats).sort();
      const recoveryEntryUrl = getRecoveryEntryUrl();

      zip.file(
        "Recovery-Pack-README.txt",
        createRecoveryPackReadme(fileLabel, selectedFormats, timestamp, recoveryEntryUrl),
      );

      for (const format of exportFormats) {
        const formatFolder = zip.folder(format);

        if (format === "TXT") {
          shards.forEach((shard, index) => {
            formatFolder!.file(`${fileLabel}-${index + 1}-${timestamp}.txt`, shard);
          });
        }

        if (format === "PNG") {
          const qrCodes = await Promise.all(
            shards.map((shard, index) =>
              QRCode.toDataURL(shard).then((url: string) => ({
                index,
                url,
              })),
            ),
          );

          qrCodes.forEach(({ url, index }) => {
            const imgBlob = dataURLtoBlob(url);
            formatFolder!.file(`${fileLabel}-${index + 1}-${timestamp}.png`, imgBlob);
          });
        }

        if (format === "PDF") {
          const setId = await getSetId(shards[0]);
          const pdfFiles = await Promise.all(
            shards.map((shard, index) =>
              createShardPdfBlob({
                shard,
                index: index + 1,
                total: shards.length,
                required: requiredShards,
                setId,
                recoveryUrl: recoveryEntryUrl,
              }).then((pdfBlob) => ({
                index,
                pdfBlob,
              })),
            ),
          );

          pdfFiles.forEach(({ index, pdfBlob }) => {
            formatFolder!.file(`${fileLabel}-${index + 1}-${timestamp}.pdf`, pdfBlob);
          });
        }
      }

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${fileLabel}-${timestamp}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccessMessage("Shards exported. Keep password and shards in separate locations.");
    } catch (error) {
      console.error(error);
      setErrorMessage("Export failed. Try again or choose fewer formats at once.");
    } finally {
      setIsExporting(false);
    }
  };

  const dataURLtoBlob = (dataURL: string) => {
    const arr = dataURL.split(",");
    const mime = arr[0].match(/:(.*?);/)?.[1] || "image/png";
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  };

  const handleGenerateShards = async () => {
    if (!secret.trim() || !password.trim()) {
      setErrorMessage("Your secret and password are both required.");
      setSuccessMessage("");
      setShards([]);
      return;
    }

    if (exportFormats.size === 0) {
      setErrorMessage("Pick at least one export format (TXT, PNG, or PDF).");
      setSuccessMessage("");
      setShards([]);
      return;
    }

    try {
      const shares = await splitString(secret, totalShards, requiredShards, password);
      setShards(shares);
      setSafetyChecklist({
        distributedShards: false,
        passwordStoredSeparately: false,
      });
      setErrorMessage("");
      setSuccessMessage("Shards generated. Review the safety checklist, then export.");
    } catch (error) {
      console.error(error);
      setErrorMessage("Shard generation failed. Try a shorter secret or regenerate once.");
      setSuccessMessage("");
      setShards([]);
    }
  };

  const generatePassword = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    const newPassword = btoa(String.fromCharCode(...bytes));
    setShowPassword(true);
    setPassword(newPassword);
    setErrorMessage("");
  };

  return (
    <section className={exportingStep ? "sheet export" : "sheet"}>
      <div className="panel">
        {!exportingStep && (
          <>
            <p className="intro">Split a secret into encrypted pieces and store them separately.</p>
            <label htmlFor="secret">Secret</label>
            <textarea
              id="secret"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              required
              aria-invalid={fieldErrors.secret && !secret.trim()}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              rows={4}
              placeholder="Recovery phrase, key, or private text"
            />
            <div className="row">
              <label htmlFor="password">Password</label>
              <button className="link" onClick={generatePassword}>
                Generate
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                id="password"
                autoComplete="new-password"
                spellCheck={false}
                required
                aria-invalid={fieldErrors.password && !password.trim()}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Create a strong password"
              />
              <button
                className="eye"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeSlashIcon /> : <EyeIcon />}
              </button>
            </div>
            {password && (
              <div className="strength">
                <div
                  className={getPasswordStrengthColor()}
                  style={{ width: `${(passwordStrength + 1) * 20}%` }}
                />
                <strong>{passwordStrengthLabels[passwordStrength]}</strong> · {passwordFeedback}
              </div>
            )}
            <p className="hint">Recovery always requires this password.</p>
          </>
        )}
        {exportingStep && (
          <>
            <h2>
              Export {totalShards} {totalShards === 1 ? "shard" : "shards"}
            </h2>
            <label htmlFor="label">
              Shard label <small>Optional</small>
            </label>
            <input
              type="text"
              id="label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. Personal backup"
            />
            <p className="hint">
              Choose one or more formats. Your ZIP includes recovery instructions. PNG and printable PDF files
              include QR codes.
            </p>
            <div className="options formats">
              {["TXT", "PNG", "PDF"].map((format) => (
                <button
                  key={format}
                  aria-pressed={exportFormats.has(format)}
                  onClick={() => handleFormatChange(format)}
                >
                  {format}
                </button>
              ))}
            </div>
            {shards.length > 0 && (
              <fieldset className="note">
                <legend className="sr-only">Safety checklist</legend>
                <strong>Before exporting, confirm both items</strong>
                <label>
                  <input
                    type="checkbox"
                    checked={safetyChecklist.passwordStoredSeparately}
                    onChange={() => toggleSafetyChecklistItem("passwordStoredSeparately")}
                  />
                  I stored the password separately from the shards.
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={safetyChecklist.distributedShards}
                    onChange={() => toggleSafetyChecklistItem("distributedShards")}
                  />
                  I plan to store shards in different places.
                </label>
              </fieldset>
            )}
            <button
              className={shards.length ? "link" : "primary"}
              onClick={handleGenerateShards}
              disabled={isExporting}
            >
              {shards.length ? "Regenerate shards" : "Generate shards"}
            </button>
          </>
        )}
        {errorMessage && <p role="alert">{errorMessage}</p>}
        {successMessage && <p role="status">{successMessage}</p>}
        <div className="actions">
          {exportingStep && (
            <button className="back" onClick={prevStep} disabled={isExporting}>
              Back
            </button>
          )}
          {!exportingStep && (
            <button className="primary" onClick={nextStep}>
              Continue to export
            </button>
          )}
          {exportingStep && shards.length > 0 && (
            <button className="primary" onClick={exportShards} disabled={!allSafetyChecksDone || isExporting}>
              {isExporting ? "Exporting…" : "Export shards"}
            </button>
          )}
        </div>
      </div>
      <aside>
        <div className="setup">
          <h2>Recovery setup</h2>
          {!exportingStep && (
            <select
              aria-label="Shard preset"
              value={selectedPreset}
              onChange={(event) => handlePresetChange(event.target.value as PresetKey)}
            >
              {presetOptions.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.title}
                  {preset.key !== "custom" && ` · ${preset.required} of ${preset.total}`}
                </option>
              ))}
            </select>
          )}
        </div>
        <ShardPrint key={`${totalShards}-${requiredShards}`} total={totalShards} required={requiredShards} />
        <div className="counts">
          <Count
            label="Total shards"
            value={totalShards}
            onChange={handleTotalChange}
            locked={exportingStep}
          />
          <Count
            label="Needed to recover"
            value={requiredShards}
            onChange={handleRequiredChange}
            locked={exportingStep}
          />
        </div>
        <p className="summary" aria-live="polite">
          <strong>
            {totalShards === 1
              ? "One shard"
              : requiredShards === totalShards
                ? `All ${totalShards} shards`
                : `Any ${requiredShards} of ${totalShards} shards`}
          </strong>{" "}
          plus your password. {recoverySummary}
        </p>
      </aside>
    </section>
  );
}

function Count({
  label,
  value,
  onChange,
  locked,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  locked: boolean;
}) {
  return (
    <div className="count">
      <span>{label}</span>
      <div>
        {!locked && (
          <button
            aria-label={`Decrease ${label.toLowerCase()}`}
            disabled={value === 1}
            onClick={() => onChange(value - 1)}
          >
            −
          </button>
        )}
        <output>{value}</output>
        {!locked && (
          <button
            aria-label={`Increase ${label.toLowerCase()}`}
            disabled={value === 10}
            onClick={() => onChange(value + 1)}
          >
            +
          </button>
        )}
      </div>
    </div>
  );
}
