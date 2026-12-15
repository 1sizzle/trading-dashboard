import { put } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/core/db";
import { formatNewYorkDateTime } from "@/lib/trading/calc";
import { readUploadToken } from "@/lib/mentor/upload-token";

// Upload link made by the mentor's `screenshot_upload_link` tool. The signed token is the
// permission (one trade, 30 minutes), so no login is needed: Claude's code sandbox can POST to it,
// and opening it in a browser gives a paste / drop page.
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_FILES = 10;

type Params = { params: Promise<{ token: string }> };

async function tradeFor(token: string) {
  const id = await readUploadToken(token);
  return id ? db.trade.findUnique({ where: { id }, include: { _count: { select: { screenshots: true } } } }) : null;
}

const expired = () =>
  new Response("This upload link has expired or is invalid - ask the mentor for a new one.", { status: 403 });

export async function POST(request: Request, { params }: Params) {
  const trade = await tradeFor((await params).token);
  if (!trade) return expired();

  let files: File[] = [];
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    files = (await request.formData()).getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  } else if (type.startsWith("image/")) {
    const body = await request.arrayBuffer();
    files = [new File([body], `screenshot.${type.split("/")[1]?.split(";")[0] || "png"}`, { type })];
  }
  if (files.length === 0) return Response.json({ error: "Send images as multipart field 'file', or a raw image body." }, { status: 400 });
  if (trade._count.screenshots + files.length > MAX_FILES) {
    return Response.json({ error: `A trade can hold ${MAX_FILES} screenshots.` }, { status: 400 });
  }

  const saved: string[] = [];
  const skipped: string[] = [];
  for (const file of files) {
    if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
      skipped.push(file.name);
      continue;
    }
    const blob = await put(`trade-screenshots/${trade.id}/${crypto.randomUUID()}-${file.name}`, file, { access: "private" });
    const row = await db.tradeScreenshot.create({ data: { tradeId: trade.id, url: blob.url, caption: "Added by the mentor" } });
    saved.push(row.id);
  }
  try {
    revalidatePath("/dashboard/trading/journal");
  } catch {}
  return Response.json({ trade: trade.id, saved: saved.length, skipped });
}

export async function GET(_request: Request, { params }: Params) {
  const trade = await tradeFor((await params).token);
  if (!trade) return expired();
  const label = `${trade.symbol ?? ""} ${trade.direction === "LONG" ? "long" : "short"} · ${formatNewYorkDateTime(trade.entryTime)} NY${
    trade.accountName ? ` · ${trade.accountName}` : ""
  }`.replace(/[<>&"]/g, "");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Add screenshots</title><style>
body{margin:0;background:#0a0a0a;color:#e5e5e5;font:15px system-ui,sans-serif;display:flex;justify-content:center}
main{width:min(560px,100% - 32px);padding:32px 0}h1{font-size:20px;margin:0 0 4px}p{color:#a3a3a3;margin:0 0 20px}
label{display:block;border:2px dashed #525252;border-radius:12px;padding:40px 16px;text-align:center;cursor:pointer}
label.over{border-color:#a78bfa;background:#a78bfa14}input{display:none}#log{margin-top:16px;white-space:pre-line}
</style></head><body><main><h1>Add screenshots to this trade</h1><p>${label} · ${trade._count.screenshots} already attached</p>
<label id="drop">Paste (Ctrl+V), drop images here, or tap to choose<input id="pick" type="file" accept="image/*" multiple></label>
<div id="log"></div></main><script>
const log=document.getElementById("log"),drop=document.getElementById("drop");
async function send(files){files=[...files].filter(f=>f.type.startsWith("image/"));if(!files.length)return;
log.textContent+="Uploading "+files.length+"...\\n";const fd=new FormData();files.forEach(f=>fd.append("file",f));
const r=await fetch(location.href,{method:"POST",body:fd});const j=await r.json().catch(()=>({error:"Upload failed"}));
log.textContent+=r.ok?"Saved "+j.saved+" to the journal"+(j.skipped.length?" ("+j.skipped.length+" skipped: not an image or over 8MB)":"")+".\\n":(j.error||"Upload failed")+"\\n";}
document.getElementById("pick").onchange=e=>send(e.target.files);
document.onpaste=e=>send([...e.clipboardData.items].map(i=>i.getAsFile()).filter(Boolean));
drop.ondragover=e=>{e.preventDefault();drop.classList.add("over")};drop.ondragleave=()=>drop.classList.remove("over");
drop.ondrop=e=>{e.preventDefault();drop.classList.remove("over");send(e.dataTransfer.files)};
</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
