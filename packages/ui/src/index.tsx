import { applications, type Application } from "@kindle-clover/shared";
import { Sprout, Store } from "lucide-react";

function ApplicationHeading({ application }: { application: Application }) {
  const details = applications[application];
  const Icon = application === "farm" ? Sprout : Store;
  return (
    <>
      <Icon aria-hidden="true" size={40} strokeWidth={1.5} />
      <p className="brand-name">Kindle Clover</p>
      <h1>{details.name}</h1>
      <p>{details.description}</p>
    </>
  );
}

export function LoginScreen({ application, action, hasError }: {
  application: Application;
  action: (formData: FormData) => Promise<void>;
  hasError: boolean;
}) {
  return (
    <main className={`foundation foundation--${application}`}>
      <section className="foundation-card">
        <ApplicationHeading application={application} />
        <form className="login-form" action={action}>
          {hasError && <p role="alert" className="login-error">เข้าสู่ระบบไม่สำเร็จ โปรดตรวจสอบข้อมูลหรือรอสักครู่แล้วลองใหม่</p>}
          <label htmlFor="email">อีเมล</label>
          <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} />
          <label htmlFor="password">รหัสผ่าน</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
          <button type="submit">เข้าสู่ระบบ</button>
        </form>
      </section>
    </main>
  );
}
