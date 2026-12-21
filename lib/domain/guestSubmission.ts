export type GuestSubmission =
  | {action:'inventory';fields:{name:string;product:string;category:string;quantity:string;status:string}}
  | {action:'maintenance';fields:{name:string;title:string;location:string;severity:string;notes:string}}
  | {action:'signup';fields:{id:string;name:string}};
const allowed=new Set(['inventory','maintenance','signup']);
export function parseGuestSubmission(value:unknown):GuestSubmission|null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data=value as Record<string,unknown>;
  if(typeof data.action!=='string'||!allowed.has(data.action)||Object.keys(data).some(k=>!['action','fields'].includes(k))) return null;
  if(!data.fields||typeof data.fields!=='object'||Array.isArray(data.fields)) return null;
  const raw=data.fields as Record<string,unknown>;
  if(Object.values(raw).some(v=>typeof v!=='string')) return null;
  const read=(key:string,min:number,max:number)=>{
    const v=typeof raw[key]==='string'?raw[key].normalize('NFC').trim():'';
    return v.length>=min&&v.length<=max&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(v)?v:null;
  };
  const keys=(xs:string[])=>Object.keys(raw).every(k=>xs.includes(k));
  const name=read('name',data.action==='signup'?2:0,100);
  if(name===null) return null;
  if(data.action==='inventory') {
    const product=read('product',1,140),category=read('category',1,20),quantity=read('quantity',0,100),status=read('status',1,10);
    if(!keys(['name','product','category','quantity','status'])||product===null||quantity===null||!category||!['food','cleaning','disposables'].includes(category)||!status||!['out','low'].includes(status))return null;
    return {action:'inventory',fields:{name,product,category,quantity,status}};
  }
  if(data.action==='maintenance') {
    const title=read('title',1,140),location=read('location',0,100),severity=read('severity',1,10),notes=read('notes',0,600);
    if(!keys(['name','title','location','severity','notes'])||title===null||location===null||notes===null||!severity||!['low','medium','high'].includes(severity))return null;
    return {action:'maintenance',fields:{name,title,location,severity,notes}};
  }
  const id=read('id',36,36);
  if(!keys(['id','name'])||!id||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return null;
  return {action:'signup',fields:{id,name}};
}
