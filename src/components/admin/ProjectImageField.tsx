"use client";

import { Eye, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type IMAGE_FIELDS, imageUrl } from "@/lib/project";

const labels = {
  img: "썸네일",
  bg: "배경",
  main: "메인 화면",
  sub: "서브 화면",
  tp: "타입 (PC)",
  tpm: "타입 (모바일)",
};
const types = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default function ProjectImageField({ name, value }: { name: (typeof IMAGE_FIELDS)[number]; value: string }) {
  const [path, setPath] = useState(value);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const label = labels[name];
  const src = file ? preview : imageUrl(path);

  useEffect(() => {
    if (!file || error) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, error]);

  function selectFile(input: HTMLInputElement) {
    const next = input.files?.[0];
    const message = next && (!types.includes(next.type) || next.size > 5 * 1024 * 1024 || !next.size)
      ? "5MB 이하의 JPG, PNG, WebP, GIF 파일을 선택하세요." : "";
    input.setCustomValidity(message);
    setError(message);
    setPreview("");
    setFile(next);
  }

  return (
    <div className="image-field">
      <div className="image-head">
        <label htmlFor={file ? name + "File" : name}>{label}</label>
        {src && (
          <a href={src} target="_blank" rel="noopener noreferrer" className="more" aria-label={label + " 미리보기 (새 창)"}>
            <Eye />미리보기
          </a>
        )}
      </div>
      <div className="image-source">
        {file ? (
          <div className="selected">
            <span>{file.name}</span>
            <button type="button" aria-label={label + " 파일 선택 취소"} className="icon-btn" onClick={() => {
              const input = upload.current;
              if (!input) return;
              input.value = "";
              selectFile(input);
              input.focus();
            }}><X /></button>
          </div>
        ) : (
          <input
            id={name} name={name} value={path} maxLength={2048} placeholder="파일명 또는 이미지 주소"
            onChange={e => setPath(e.target.value)}
          />
        )}
        <label className="krds-btn tertiary">
          <Upload />파일 선택
          <input
            className="sr-only" type="file" id={name + "File"} name={name + "File"} aria-label={label + " 파일 선택"}
            aria-describedby="upload-help" accept={types.join(",")} ref={upload}
            onChange={e => selectFile(e.currentTarget)}
          />
        </label>
      </div>
      {error && <p role="alert" className="input-error">{error}</p>}
    </div>
  );
}
