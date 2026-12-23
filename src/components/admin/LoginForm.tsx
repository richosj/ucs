"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { login } from "@/app/actions";

type LoginProps = {
  remembered: string;
};

export default function LoginForm({ remembered }: LoginProps) {
  const [state, submit, pending] = useActionState(login, { error: "" });
  const [show, setShow] = useState(false);
  const [username, setUsername] = useState(remembered);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(Boolean(remembered));
  const [dirty, setDirty] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const error = !pending && !dirty && state.error;
  const validity = error ? { "aria-invalid": true, "aria-describedby": "login-error" } : {};

  useEffect(() => {
    if (error) passwordRef.current?.focus();
  }, [error]);

  return (
    <form action={submit} className="form-stack" onInput={() => setDirty(true)} onSubmit={() => setDirty(false)}>
        <label htmlFor="username">
          아이디
          <input
            className="krds-input" id="username" name="username" autoComplete="username"
            placeholder="아이디를 입력하세요" required value={username}
            onChange={e => setUsername(e.target.value)} {...validity}
          />
        </label>
        <div>
          <label htmlFor="password">비밀번호</label>
          <div className="password">
            <input
              className="krds-input" id="password" name="password" autoComplete="current-password"
              placeholder="비밀번호를 입력하세요" required type={show ? "text" : "password"}
              ref={passwordRef} value={password} onChange={e => setPassword(e.target.value)} {...validity}
            />
            <button
              type="button" className="icon-btn" aria-pressed={show}
              aria-label={show ? "비밀번호 숨기기" : "비밀번호 표시"}
              onClick={() => { setShow(!show); passwordRef.current?.focus(); }}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        <label className="remember">
          <input type="checkbox" name="remember" checked={remember} onChange={e => setRemember(e.target.checked)} />
          아이디 저장
        </label>
        {error && <p className="input-error" role="alert" id="login-error">{error}</p>}
        <button type="submit" className="krds-btn primary large" disabled={pending}>
          {pending ? "로그인 중…" : "로그인"}
        </button>
    </form>
  );
}
