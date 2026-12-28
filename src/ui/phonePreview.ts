/**
 * «وضعية الجوال»: the app shown at a phone's width, so its phone layout can be tried on a computer.
 * The page is loaded again as ?phone=1 and holds only the phone window, so one copy of the app runs
 * (two copies would write over each other's saved data).
 */
import '../fonts-offline.css';
import { markPlaceSwitch } from '../utils/place';
import { setVoiceBypass } from './voiceBypass';
import { isOwnerCode } from '../utils/userCodeAuth';

const PHONE = { w: 390, h: 844 };
const PARAM = 'phone';

const urlWith = (on: boolean) => {
  const url = new URL(window.location.href);
  if (on) url.searchParams.set(PARAM, '1');
  else url.searchParams.delete(PARAM);
  return url.toString();
};

export const wantsPhonePreview = () =>
  window.self === window.top && new URLSearchParams(window.location.search).has(PARAM);

/** The button is for wide screens, and never inside the phone window itself. */
export const canPreviewPhone = () => window.self === window.top && window.screen.width >= 600;

export const enterPhonePreview = () => { markPlaceSwitch(); window.location.assign(urlWith(true)); };

/** زر «تجربة المستخدم» مؤقت للمى وحدها: حسابها هو المسجَّل على هذا الجهاز */
const isLama = () => {
  try {
    const email: string = JSON.parse(localStorage.getItem('raqim-auth') || '{}')?.user?.email || '';
    if (!email) return false;
    const code: string = JSON.parse(localStorage.getItem('RAQIM_APP_STATE_V2') || '{}')?.userCode || '';
    return isOwnerCode(email.split('@')[0]) || isOwnerCode(code) || email === 'admin@raqim.codes';
  } catch { return false; }
};

export function showPhonePreview() {
  const stage = document.createElement('div');
  stage.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;gap:12px;' +
    'padding:12px;box-sizing:border-box;background:#DEDBD3;overflow:hidden;font-family:Tajawal,sans-serif';

  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = 'الرجوع للأصل';
  back.style.cssText =
    'flex:none;height:40px;padding:0 22px;border:0;border-radius:20px;background:#1A1917;color:#FAF9F6;' +
    'font:700 15px Tajawal,sans-serif;cursor:pointer';
  back.onclick = () => { markPlaceSwitch(); window.location.assign(urlWith(false)); };

  const slot = document.createElement('div');
  const frame = document.createElement('iframe');
  frame.title = 'التطبيق بوضعية الجوال';
  frame.src = urlWith(false);
  frame.allow = 'microphone; clipboard-write; fullscreen';
  frame.style.cssText =
    `width:${PHONE.w}px;height:${PHONE.h}px;border:0;border-radius:36px;background:#F6F4EF;` +
    'transform-origin:top left;box-shadow:0 18px 50px rgba(0,0,0,.25)';
  slot.appendChild(frame);

  // the whole phone stays on the screen, without scrolling
  const fit = () => {
    const scale = Math.min(1, (window.innerHeight - 76) / PHONE.h, (window.innerWidth - 24) / PHONE.w);
    frame.style.transform = `scale(${scale})`;
    slot.style.width = `${PHONE.w * scale}px`;
    slot.style.height = `${PHONE.h * scale}px`;
  };
  window.addEventListener('resize', fit);
  fit();

  const top = document.createElement('div');
  top.style.cssText = 'flex:none;display:flex;gap:10px';
  top.append(back);
  if (isLama()) {
    const trial = document.createElement('button');
    trial.type = 'button';
    trial.textContent = 'تجربة المستخدم';
    trial.style.cssText = back.style.cssText;
    let on = false;
    const show = () => { trial.style.background = on ? '#15803D' : '#8C8C8C'; trial.setAttribute('aria-pressed', String(on)); };
    trial.onclick = () => { on = !on; setVoiceBypass(frame, on); show(); };
    show();
    top.append(trial);
  }
  stage.append(top, slot);
  document.body.appendChild(stage);
}
