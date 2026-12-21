// One optional reference per installation. Never add coordinates to a book.
const key='daybook:home:'+location.pathname
export function hasHome() {
  try { return !!localStorage.getItem(key) } catch { return false }
}
export function forgetHome() {
  localStorage.removeItem(key)
}
function locate() {
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Location unavailable. Check permission and try again.'))
    if (!navigator.geolocation) return fail()
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const {latitude,longitude,accuracy}=coords
      if (!(accuracy<=100)) return fail()
      resolve({latitude,longitude})
    },fail,{timeout:10000,maximumAge:30000,enableHighAccuracy:true})
  })
}
export async function rememberHome() {
  localStorage.setItem(key,JSON.stringify(await locate()))
}
export async function atHome() {
  if (!hasHome()) return false
  const saved=localStorage.getItem(key)
  const a=JSON.parse(saved), b=await locate()
  const rad=Math.PI/180
  const h=Math.sin((a.latitude-b.latitude)*rad/2)**2 +
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2
  return saved===localStorage.getItem(key) && 12742000*Math.asin(Math.sqrt(h))<=150
}
