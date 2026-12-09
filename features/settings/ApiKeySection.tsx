import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import { InputField } from '../../components/InputField';
import { Notice } from '../../components/States';
import { userMessage } from '../../lib/errors';
import {
  API_KEY_URL,
  isPlausibleKey,
  RATE_LIMITS_URL,
  setVisitorKey,
  useHasVisitorKey,
} from '../../lib/visitorKey';
import { checkKey } from '../../services/browserGemini';

const LINK =
  'text-accent-text underline decoration-accent-text/40 hover:decoration-accent-text break-all';

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={LINK}>
      {children}
    </a>
  );
}

/** Demo kipinde ziyaretçinin kendi Gemini anahtarını bağladığı bölüm. */
export function ApiKeySection() {
  const hasKey = useHasVisitorKey();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function connect(e: FormEvent) {
    e.preventDefault();
    const key = value.trim();
    if (!isPlausibleKey(key)) {
      setError('Anahtar AQ. ya da AIza ile başlamalı ve boşluk içermemeli.');
      return;
    }
    setError(undefined);
    setStatus('Anahtar deneniyor…');
    setBusy(true);
    try {
      await checkKey(key);
      setVisitorKey(key);
      setValue('');
      setStatus('Bağlandı. Yapay zeka adımları artık kendi anahtarınla çalışır.');
    } catch (err) {
      setStatus('');
      setError(userMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="ai-baglanti" className="flex flex-col gap-4">
      <h3 id="ai-baglanti" className="text-lg font-semibold text-ink">
        Yapay zeka bağlantısı
      </h3>
      <p className="max-w-[62ch] text-ink-2">
        Bu demo sitenin sahibinin anahtarını kullanmaz. Anahtar girmezsen örnek yanıtlar görürsün.
        Kendi ücretsiz Gemini anahtarını girersen gerçek yanıt alırsın.
      </p>

      <div className="flex flex-col gap-2">
        <h4 className="font-medium text-ink">Anahtarı nasıl alırım?</h4>
        <ol className="flex max-w-[62ch] list-decimal flex-col gap-1.5 pl-5 text-ink-2">
          <li>
            <External href={API_KEY_URL}>{API_KEY_URL.replace('https://', '')}</External> adresini
            aç. Google hesabınla giriş yap.
          </li>
          <li>
            <strong className="font-semibold text-ink">Create API key</strong> düğmesine bas. Proje
            sorulursa var olanı seç ya da yeni proje oluştur.
          </li>
          <li>
            <code>AQ.</code> ya da <code>AIza</code> ile başlayan anahtarı kopyala.
          </li>
          <li>
            Anahtarı aşağıdaki alana yapıştır. <strong className="font-semibold">Bağla</strong>{' '}
            düğmesine bas.
          </li>
        </ol>
        <p className="text-sm text-ink-3">Ödeme bilgisi gerekmez.</p>
      </div>

      {hasKey ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-ink">Kendi anahtarın bu sekmede bağlı.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setVisitorKey(null);
              setStatus('Anahtar silindi. Demo örnek yanıtlara döndü.');
            }}
          >
            Anahtarı sil
          </Button>
        </div>
      ) : (
        <form onSubmit={connect} noValidate className="flex max-w-md flex-col gap-3">
          <InputField
            label="Gemini API anahtarı"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="AQ.… ya da AIza…"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={error}
            hint="Yalnız bu sekmede kalır. Sekmeyi kapatınca silinir."
          />
          <div>
            <Button type="submit" disabled={busy || !value.trim()}>
              {busy ? 'Deneniyor…' : 'Bağla'}
            </Button>
          </div>
        </form>
      )}
      <p role="status" className="text-sm text-ink-2">
        {status}
      </p>

      <Notice>
        <ul className="flex list-disc flex-col gap-1.5 pl-4">
          <li>
            Anahtar yalnız bu tarayıcı sekmesinde tutulur. Sunucuya, depoya ve kayıtlara yazılmaz.
            İstekler tarayıcından doğrudan Google’a gider.
          </li>
          <li>
            Ücretsiz katmanda Google gönderilen içeriği ürün geliştirmede kullanabilir. Gerçek CV
            yerine örnek bir CV kullan.
          </li>
          <li>
            Ücretsiz katmanın dakikalık ve günlük istek sınırı var. Sınır anahtar başına değil,
            proje başınadır. Daha çok istek için AI Studio’da aynı projeye faturalandırma aç;
            anahtar değişmez. Ayrıntı: <External href={RATE_LIMITS_URL}>istek sınırları</External>.
          </li>
          <li>
            Cloud Console’dan indirilen JSON (servis hesabı) dosyası kabul edilmez. Bu yol limitsiz
            değildir: Vertex AI’da da kota vardır ve faturalandırma gerekir. Google, servis hesabı
            anahtarını tarayıcı uygulamalarında kullanmayı önermez; anahtar süresiz geçerlidir,
            sızarsa projen kullanılır.
          </li>
          <li>
            Demoda gönderim kapalıdır. Tarayıcı şirket sayfalarını okuyamaz; bulunan İK maili
            doğrulanmamış aday olarak görünür.
          </li>
          <li>Ortak bilgisayarda işin bitince “Anahtarı sil” düğmesine bas.</li>
        </ul>
      </Notice>
    </section>
  );
}
