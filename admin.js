(() => {
"use strict";
const cfg=window.BUYORA_CONFIG||{};
const ready=cfg.supabaseUrl&&cfg.supabaseAnonKey&&cfg.supabaseUrl.startsWith("https://")&&!cfg.supabaseUrl.includes("YOUR_")&&!cfg.supabaseAnonKey.includes("YOUR_");
const db=ready&&window.supabase?window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey):null;
const $=id=>document.getElementById(id);
const money=n=>"R "+Number(n||0).toLocaleString("en-ZA",{minimumFractionDigits:2,maximumFractionDigits:2});
let editingImageUrl="";
function msg(id,text){$(id).textContent=text;}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function notify(text){alert(text);}
async function isAdmin(user){
 if(!user)return false;
 const {data,error}=await db.from("profiles").select("role").eq("id",user.id).single();
 return !error&&data?.role==="admin";
}
async function checkSession(){
 if(!db){msg("loginMessage","Supabase is not configured yet. Add your project URL and public key in config.js after setup.");return;}
 const {data}=await db.auth.getSession();
 if(data.session&&await isAdmin(data.session.user)){showDashboard();return;}
 if(data.session){await db.auth.signOut();msg("loginMessage","This account does not have administrator permission.");}
}
function showDashboard(){$("loginView").classList.add("hidden");$("dashboardView").classList.remove("hidden");loadAll();}
$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!db){msg("loginMessage","Connect Supabase first by updating config.js.");return;}
 $("loginBtn").disabled=true;msg("loginMessage","Signing in...");
 const {data,error}=await db.auth.signInWithPassword({email:$("adminEmail").value.trim(),password:$("adminPassword").value});
 $("loginBtn").disabled=false;
 if(error){msg("loginMessage",error.message);return;}
 if(!(await isAdmin(data.user))){await db.auth.signOut();msg("loginMessage","Access denied. This account is not an administrator.");return;}
 showDashboard();
});
$("logoutBtn").addEventListener("click",async()=>{if(db)await db.auth.signOut();location.reload();});
document.querySelectorAll("[data-section]").forEach(el=>el.addEventListener("click",()=>showSection(el.dataset.section)));
document.querySelectorAll("[data-go]").forEach(el=>el.addEventListener("click",()=>showSection(el.dataset.go)));
function showSection(id){document.querySelectorAll(".section").forEach(s=>s.classList.toggle("active",s.id===id));document.querySelectorAll("[data-section]").forEach(s=>s.classList.toggle("active",s.dataset.section===id));$("pageTitle").textContent=({overview:"Dashboard overview",products:"Product management",orders:"Order management",customers:"Customer management"})[id]||"Dashboard";}
async function loadAll(){await Promise.all([loadStats(),loadProducts(),loadOrders(),loadCustomers()]);}
async function loadStats(){
 const [{data:orders},{count:productCount},{count:customerCount}]=await Promise.all([
 db.from("orders").select("total_amount,payment_status"),
 db.from("products").select("*",{count:"exact",head:true}).eq("active",true),
 db.from("profiles").select("*",{count:"exact",head:true}).eq("role","customer")
 ]);
 const paid=(orders||[]).filter(o=>o.payment_status==="paid").reduce((s,o)=>s+Number(o.total_amount),0);
 $("salesStat").textContent=money(paid);$("ordersStat").textContent=(orders||[]).length;$("productsStat").textContent=productCount||0;$("customersStat").textContent=customerCount||0;
 $("salesNote").textContent="Paid sales total: "+money(paid)+". Pending payments are excluded from sales.";
}
async function loadProducts(){
 const {data,error}=await db.from("products").select("*").order("created_at",{ascending:false});
 if(error){$("productTable").textContent=error.message;return;}
 $("productTable").innerHTML=data.length?`<table class="table"><thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>${data.map(p=>`<tr><td><img class="product-thumb" src="${esc(p.image_url||"")}" alt="">${esc(p.name)}</td><td>${money(p.price)}</td><td>${p.stock}</td><td><span class="pill ${p.active?"good":"warn"}">${p.active?"Active":"Hidden"}</span></td><td><div class="action-row"><button class="small-btn" data-edit="${p.id}">Edit</button><button class="small-btn delete" data-delete="${p.id}">Delete</button></div></td></tr>`).join("")}</tbody></table>`:'<div class="empty">No products yet. Add your first product.</div>';
}
function resetEditor(){$("productForm").reset();$("productId").value="";$("pActive").checked=true;editingImageUrl="";$("editorTitle").textContent="Add product";$("productEditor").classList.add("hidden");msg("productMessage","");}
$("newProductBtn").addEventListener("click",()=>{$("productEditor").classList.remove("hidden");resetEditor();$("productEditor").classList.remove("hidden");});
$("cancelEdit").addEventListener("click",resetEditor);
$("productTable").addEventListener("click",async e=>{
 const edit=e.target.closest("[data-edit]");if(edit){const {data}=await db.from("products").select("*").eq("id",edit.dataset.edit).single();if(!data)return;
 $("productId").value=data.id;$("pName").value=data.name;$("pCategory").value=data.category;$("pPrice").value=data.price;$("pStock").value=data.stock;$("pDescription").value=data.description||"";$("pImageUrl").value=data.image_url||"";$("pActive").checked=data.active;editingImageUrl=data.image_url||"";$("editorTitle").textContent="Edit product";$("productEditor").classList.remove("hidden");window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"});}
 const del=e.target.closest("[data-delete]");if(del&&confirm("Delete this product?")){const {error}=await db.from("products").delete().eq("id",del.dataset.delete);if(error)notify(error.message);else{notify("Product deleted.");loadProducts();loadStats();}}
});
async function uploadImage(file){
 const ext=file.name.split(".").pop().toLowerCase();const path=`${crypto.randomUUID()}.${ext}`;
 const {error}=await db.storage.from("product-images").upload(path,file,{upsert:false,contentType:file.type});
 if(error)throw error;
 const {data}=db.storage.from("product-images").getPublicUrl(path);
 return data.publicUrl;
}
$("productForm").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("saveProductBtn");button.disabled=true;msg("productMessage","Saving product...");
 try{
 let imageUrl=$("pImageUrl").value.trim()||editingImageUrl;
 const file=$("pImage").files[0];if(file)imageUrl=await uploadImage(file);
 const record={name:$("pName").value.trim(),category:$("pCategory").value,price:Number($("pPrice").value),stock:Number($("pStock").value),description:$("pDescription").value.trim(),image_url:imageUrl||null,active:$("pActive").checked};
 const id=$("productId").value;const result=id?await db.from("products").update(record).eq("id",id):await db.from("products").insert(record);
 if(result.error)throw result.error;
 msg("productMessage","Product saved successfully.");resetEditor();await loadProducts();await loadStats();
 }catch(err){msg("productMessage",err.message||"Could not save product.");}
 button.disabled=false;
});
async function loadOrders(){
 const {data,error}=await db.from("orders").select("id,created_at,status,payment_status,total_amount,shipping_details").order("created_at",{ascending:false});
 if(error){$("ordersTable").textContent=error.message;$("recentOrders").textContent=error.message;return;}
 const rows=data||[];
 const html=rows.length?`<table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th>Update</th></tr></thead><tbody>${rows.map(o=>`<tr><td>#${esc(String(o.id).slice(0,8))}<br><small>${new Date(o.created_at).toLocaleDateString("en-ZA")}</small></td><td>${esc(o.shipping_details?.full_name||"Customer")}<br>${esc(o.shipping_details?.email||"")}</td><td>${money(o.total_amount)}</td><td><span class="pill ${o.payment_status==="paid"?"good":"warn"}">${esc(o.payment_status)}</span></td><td>${esc(o.status)}</td><td><select data-order-status="${o.id}"><option ${o.status==="pending"?"selected":""}>pending</option><option ${o.status==="processing"?"selected":""}>processing</option><option ${o.status==="shipped"?"selected":""}>shipped</option><option ${o.status==="delivered"?"selected":""}>delivered</option><option ${o.status==="cancelled"?"selected":""}>cancelled</option></select></td></tr>`).join("")}</tbody></table>`:'<div class="empty">No orders received yet.</div>';
 $("ordersTable").innerHTML=html;$("recentOrders").innerHTML=rows.length?html:'<div class="empty">No orders yet.</div>';
}
$("ordersTable").addEventListener("change",async e=>{const sel=e.target.closest("[data-order-status]");if(!sel)return;const {error}=await db.from("orders").update({status:sel.value}).eq("id",sel.dataset.orderStatus);if(error)notify(error.message);else notify("Order status updated.");});
$("refreshOrders").addEventListener("click",loadOrders);
async function loadCustomers(){
 const {data,error}=await db.from("profiles").select("id,full_name,role,created_at").order("created_at",{ascending:false});
 if(error){$("customersTable").textContent=error.message;return;}
 $("customersTable").innerHTML=data.length?`<table class="table"><thead><tr><th>Name</th><th>Account role</th><th>Joined</th></tr></thead><tbody>${data.map(c=>`<tr><td>${esc(c.full_name||"BUYORA customer")}</td><td>${esc(c.role)}</td><td>${new Date(c.created_at).toLocaleDateString("en-ZA")}</td></tr>`).join("")}</tbody></table>`:'<div class="empty">No customer profiles yet.</div>';
}
checkSession();
})();