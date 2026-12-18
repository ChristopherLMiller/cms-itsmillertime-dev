import type { ReactNode } from 'react';
import { frontendBaseUrl } from '@/utilities/productRequestUrls';
import styles from './LoginBrand.module.css';

/** Full-page branded background with a way back to the public site. */
export function LoginShell({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <nav className={styles.topBar} aria-label="Login navigation">
        <a className={styles.topLink} href={frontendBaseUrl()}>
          ← Back to itsmillertime.dev
        </a>
        {action}
      </nav>
      <div className={styles.content}>{children}</div>
    </div>
  );
}

/** Logo, name and description shown at the top of the login cards. */
export function LoginBrand({ name, as: Name = 'p' }: { name: string; as?: 'h1' | 'p' }) {
  return (
    <div className={styles.brand}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, nothing to optimize */}
      <img className={styles.logo} src="/branding/logo.svg" alt="" width={112} height={112} />
      <Name className={styles.name}>{name}</Name>
      <p className={styles.description}>
        The content manager behind itsmillertime.dev, Christopher Miller&rsquo;s personal site. This
        sign-in is for site administrators only.
      </p>
    </div>
  );
}
