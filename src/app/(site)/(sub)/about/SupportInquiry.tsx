"use client";

import { useRef, useState, type FormEvent } from "react";
import styles from "./SupportInquiry.module.css";

export function SupportInquiry() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState("");

  async function copyInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = [
      `이름: ${data.get("name")}`,
      `답변받을 이메일: ${data.get("email")}`,
      "",
      data.get("message"),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setFeedback("문의 내용을 복사했습니다.");
    } catch {
      setFeedback("복사할 수 없습니다. 입력한 내용을 직접 선택해 복사해 주세요.");
    }
  }

  return (
    <>
      <button className="pill-btn main" type="button" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        Support 요청 <span aria-hidden="true">→</span>
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="support-title"
        aria-describedby="support-notice"
        onClose={() => setFeedback("")}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className={styles.header}>
          <h2 id="support-title">UI/UX 지원 문의</h2>
          <button type="button" aria-label="닫기" onClick={() => dialog.current?.close()}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M3 3L15 15M15 3L3 15" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>
        </div>
        <form className={styles.form} method="dialog" onSubmit={copyInquiry} onInput={() => setFeedback("")}>
          <div className={styles.sender}>
            <label>이름<input name="name" autoComplete="name" required /></label>
            <label>답변받을 이메일<input name="email" type="email" autoComplete="email" required /></label>
          </div>
          <label>
            문의 내용
            <textarea name="message" rows={6} required placeholder="프로젝트명과 필요한 작업, 희망 일정을 알려주세요." />
          </label>
          <p id="support-notice">메일 발송은 준비 중입니다. 작성한 내용을 복사해 이용해 주세요.</p>
          <div className={styles.actions}>
            <span role="status">{feedback}</span>
            <button type="submit" className="pill-btn main">문의 내용 복사</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
