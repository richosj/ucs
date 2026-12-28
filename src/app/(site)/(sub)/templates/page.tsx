import Workspace from "./Workspace";
import s from "./templates.module.css";

export const metadata = { title: "Template — UCS Creative Service" };

export default function TemplatesPage() {
  return (
    <div className={s.page}>
      <header className={s.intro}>
        <h1>Template</h1>
        <p>KRDS 기준으로 만든 ALL4LAND 화면 템플릿입니다.<br />업무에 맞는 화면을 미리 보고 저장하세요.</p>
        <aside>
          <span className="chrome" aria-hidden="true">×　»</span>
          <h2>Template:</h2>
          <p>Map / Admin / KRDS Based / Preview &amp; Download</p>
        </aside>
      </header>
      <Workspace />
    </div>
  );
}
