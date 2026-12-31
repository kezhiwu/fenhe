// 舞台：界面排在多大的一块地方里。手机上一比一，不缩小；屏幕大的放大一些，也多露出一些，铺满整个窗口。
// 大小只在这里算。别处要用宽高，画的时候当场读 STAGE，不要另存一份：窗口一变它就跟着变。
interface Pad { t: number; r: number; b: number; l: number }
/** w、h：舞台自己的宽高；k：放大几倍；x、y：舞台中心在窗口的哪一点；pad：舞台外面、窗口以内的四条边（刘海、底部横条），按舞台的尺寸算 */
export const STAGE = { w: 844, h: 390, k: 1, x: 422, y: 195, pad: { t: 0, r: 0, b: 0, l: 0 } as Pad };

/** 再窄再矮就排不下了，宁可缩小 */
const LEAST = [736, 340];
/** 屏幕有这么大的几倍，就放大几倍 */
const PER = [900, 430];

/** 照窗口和安全区定舞台；big 是设置里的界面大小 */
export function fitStage(win: [number, number], pad: Pad, big = 1) {
  const aw = Math.max(1, win[0] - pad.l - pad.r), ah = Math.max(1, win[1] - pad.t - pad.b);
  const k = Math.min(Math.max(1, Math.min(aw / PER[0], ah / PER[1])) * big, aw / LEAST[0], ah / LEAST[1]);
  const w = Math.round(aw / k), h = Math.round(Math.min(ah / k, w * 0.86)); // 竖着拿的窗口不拉成长条
  const y = pad.t + ah / 2, spare = (ah / k - h) / 2;
  Object.assign(STAGE, { w, h, k, x: pad.l + aw / 2, y, pad: { t: pad.t / k + spare, r: pad.r / k, b: pad.b / k + spare, l: pad.l / k } });
  return { ...STAGE };
}

/** 舞台高不过 480 就按手机排（css/phone.css 用同一条线） */
export const onPhone = () => STAGE.h <= 480;
