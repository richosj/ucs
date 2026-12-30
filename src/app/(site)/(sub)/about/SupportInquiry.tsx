"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import styles from "./SupportInquiry.module.css";

const closeDelay = 4000;
const sendError = "메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.";

export function SupportInquiry({ canSend }: { canSend: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sentTo, setSentTo] = useState("");

  useEffect(() => {
    if (!sentTo) return;
    const timer = setTimeout(() => dialog.current?.close(), closeDelay);
    return () => clearTimeout(timer);
  }, [sentTo]);

  async function copyInquiry(form: HTMLFormElement) {
    const data = new FormData(form);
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

  async function sendInquiry(form: HTMLFormElement) {
    if (sending) return;
    setSending(true);
    setFailed(false);
    setFeedback("");
    const inquiry = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch("/ucs/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inquiry),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok) {
        form.reset();
        if (dialog.current?.open) setSentTo(String(inquiry.email));
      } else {
        setFailed(true);
        setFeedback(result?.error ?? sendError);
      }
    } catch {
      setFailed(true);
      setFeedback(sendError);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void (canSend ? sendInquiry(event.currentTarget) : copyInquiry(event.currentTarget));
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
        onClose={() => { setFeedback(""); setFailed(false); setSentTo(""); }}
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
        {sentTo ? (
          <div className={styles.done}>
            <svg className={styles.check} viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r="36" />
              <path d="M24 41 L35 52 L57 29" pathLength={1} />
            </svg>
            <div id="support-notice" role="status">
              <strong>문의를 보냈습니다</strong>
              <p>담당자가 확인한 뒤 아래 주소로 답변드리겠습니다.</p>
              <b>{sentTo}</b>
            </div>
            <button type="button" className="pill-btn main" autoFocus aria-describedby="support-notice"
              onClick={() => dialog.current?.close()}>확인</button>
            <small>잠시 후 창이 자동으로 닫힙니다.</small>
            <i className={styles.timer} style={{ "--delay": `${closeDelay}ms` } as CSSProperties} />
          </div>
        ) : (
          <form className={styles.form} method="dialog" onSubmit={submit} onInput={() => setFeedback("")}>
            <div className={styles.sender}>
              <label>이름<input name="name" autoComplete="name" maxLength={50} required readOnly={sending} /></label>
              <label>답변받을 이메일<input name="email" type="email" autoComplete="email" maxLength={254} required readOnly={sending} /></label>
            </div>
            <label>
              문의 내용
              <textarea name="message" rows={6} maxLength={5000} required readOnly={sending}
                placeholder="프로젝트명과 필요한 작업, 희망 일정을 알려주세요." />
            </label>
            {canSend && <input name="website" hidden tabIndex={-1} autoComplete="off" aria-hidden="true" />}
            <p id="support-notice">
              {canSend
                ? "작성한 내용은 UI/UX팀 담당자에게 메일로 전달됩니다."
                : "이곳에서는 메일을 보낼 수 없습니다. 작성한 내용을 복사해 이용해 주세요."}
            </p>
            <div className={styles.actions}>
              <span role="status">{feedback}</span>
              <div className={styles.buttons}>
                {failed && (
                  <button type="button" className="pill-btn"
                    onClick={(event) => void copyInquiry(event.currentTarget.form!)}>
                    문의 내용 복사
                  </button>
                )}
                <button type="submit" className="pill-btn main" disabled={sending}>
                  {!canSend ? "문의 내용 복사" : sending ? "보내는 중…" : "문의 보내기"}
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
