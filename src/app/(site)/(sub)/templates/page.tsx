import styles from "./templates.module.css";

export const metadata = { title: "Template — UCS Creative Service" };

const groups = [
  { name: "지도", items: ["기본형", "좌측 패널형", "검색 패널형"] },
  { name: "관리자", items: ["목록 중심형", "목록·상세 분할형"] },
];

export default function TemplatesPage() {
  return (
    <div className={styles.page}>
      <header className={`hero ${styles.intro}`}>
        <div className="dotfield" />
        <h1 className="headline">Template</h1>
        <p className="lead">
          KRDS 기준으로 만든 ALL4LAND 화면 템플릿입니다.<br />
          업무에 맞는 화면을 미리 보고 저장하세요.
        </p>
        <aside className="info-card">
          <span className="chrome" aria-hidden="true">×　»</span>
          <h2><em>Template:</em></h2>
          <ul>
            <li>Map</li>
            <li>Admin</li>
            <li>KRDS Based</li>
            <li>Preview &amp; Download</li>
          </ul>
        </aside>
      </header>
      {groups.map(({ name, items }) => (
        <section className={styles.group} key={name}>
          <h2>{name}<small>{items.length}건</small></h2>
          <div className={styles.grid}>
            {items.map((item) => (
              <article key={item} className={styles.card}>
                <span className="chrome" aria-hidden="true">×　»</span>
                <div className={styles.canvas} aria-hidden="true" />
                <div className={styles.actions}>
                  <h3><small>{name}</small>{item}</h3>
                  <button disabled>미리보기</button>
                  <button disabled>다운로드 ↓</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

