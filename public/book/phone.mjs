export function phoneDigits(value) {
  let digits=String(value).replace(/\D/g,'');
  if(digits.startsWith('1')) digits=digits.slice(1);
  return digits.slice(0,10);
}
export function phoneDisplay(value) {
  const d=phoneDigits(value);
  return d.length>6?`${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}`:d.length>3?`${d.slice(0,3)}-${d.slice(3)}`:d;
}
export function phoneSMS(value) { const d=phoneDigits(value);return d.length===10?`+1${d}`:''; }
