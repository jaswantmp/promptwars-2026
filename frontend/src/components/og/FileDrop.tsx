import { useRef, useState } from "react";
import { FileText, RefreshCw, Upload, X } from "lucide-react";
import type { UploadMeta } from "@/lib/types";
import { formatBytes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Drag/drop + browse file picker. Only file metadata is kept — file contents are never read. */
export function FileDrop({
  files,
  onAdd,
  onRemove,
  multiple,
  accept,
  hint,
  testId,
}: {
  files: UploadMeta[];
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
  multiple?: boolean;
  accept: string;
  hint: string;
  testId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const browse = () => input.current?.click();
  const showZone = multiple || files.length === 0;
  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        data-testid={`${testId}-input`}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) onAdd(list);
          e.target.value = "";
        }}
      />
      {showZone && (
        <div
          data-testid={`${testId}-dropzone`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const list = Array.from(e.dataTransfer.files);
            if (list.length) onAdd(multiple ? list : list.slice(0, 1));
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors duration-150",
            over ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50/60",
          )}
        >
          <Upload className="mb-2 size-6 text-slate-500" />
          <p className="text-sm font-medium text-slate-800">Drag and drop {multiple ? "files" : "a file"} here</p>
          <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={browse} data-testid={`${testId}-browse`}>
            Browse files
          </Button>
        </div>
      )}
      {files.map((f, i) => (
        <div key={`${f.name}-${i}`} data-testid={`${testId}-file-${i}`} className="flex items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5">
          <FileText className="size-5 shrink-0 text-blue-700" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{f.name}</p>
            <p className="text-xs text-slate-500">
              {f.type || "unknown type"} · {formatBytes(f.size)}
            </p>
          </div>
          {!multiple && (
            <Button type="button" variant="ghost" size="sm" onClick={browse} data-testid={`${testId}-replace`}>
              <RefreshCw className="size-3.5" /> Replace
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i)} data-testid={`${testId}-remove-${i}`}>
            <X className="size-4" />
          </Button>
        </div>
      ))}
    </div>
  );
}
