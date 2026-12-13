(() => {
"use strict";
const cfg = window.BUYORA_CONFIG || {};
const configured = cfg.supabaseUrl && cfg.supabaseAnonKey &&
  cfg.supabaseUrl.startsWith("https://") &&
  !cfg.supabaseUrl.includes("YOUR_") &&
  !cfg.supabaseAnonKey.includes("YOUR_");
const db = configured && window.supabase
  ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
  : null;

const demoProducts = [
 {id:"demo-1",name:"Everyday Streetwear Hoodie",category:"Fashion",price:499,image_url:"https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=700",stock:12,active:true},
 {id:"demo-2",name:"Classic Lifestyle Sneakers",category:"Shoes",price:699,image_url:"https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=700",stock:8,active:true},
 {id:"demo-3",name:"Wireless Headphones",category:"Electronics",price:399,image_url:"https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=700",stock:15,active:true},
 {id:"demo-4",name:"Everyday Shoulder Bag",category:"Accessories",price:349,image_url:"https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=700",stock:6,active:true},
 {id:"demo-5",name:"Beauty Essentials Set",category:"Beauty",price:249,image_url:"https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=700",stock:20,active:true},
 {id:"demo-6",name:"Modern Home Decor",category:"Home",price:299,image_url:"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=700",stock:9,active:true},
 {id:"demo-7",name:"Smart Watch",category:"Electronics",price:799,image_url:"https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=700",stock:5,active:true},
 {id:"demo-8",name:"Training Accessories",category:"Sports",price:199,image_url:"https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=700",stock:18,active:true}
];
let products = [];
let selectedCategory = "all";
let authMode = "login";
let currentUser = null;
let cart = JSON.parse(localStorage.getItem("buyora_cart") || "[]");

const $ = id => document.getElementById(id);
const money = value => "R " + Number(value || 0).toLocaleString("en-ZA",{minimumFractionDigits:2,maximumFractionDigits:2});
function toast(message, bad=false) {
  if (window.Toastify) Toastify({text:message,duration:2800,gravity:"top",position:"right",style:{background:bad?"#8d244c":"linear-gradient(100deg,#7012bd,#a52cff)"}}).showToast();
  else alert(message);
}
function saveCart(){localStorage.setItem("buyora_cart",JSON.stringify(cart));renderCart();}
function cartCount(){return cart.reduce((n,item)=>n+item.qty,0);}
function overlay(show){$("overlay").classList.toggle("show",show);}
function openCart(){ $("cartDrawer").classList.add("open"); overlay(true); }
function closeCart(){ $("cartDrawer").classList.remove("open"); if(!$("accountModal").classList.contains("show")&&!$("checkoutModal").classList.contains("show")&&!$("ordersModal").classList.contains("show"))overlay(false);}
function openModal(id){$(id).classList.add("show");overlay(true);}
function closeModal(id){$(id).classList.remove("show");if(!$("cartDrawer").classList.contains("open"))overlay(false);}
function safeText(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

async function loadProducts(){
  $("storeStatus").textContent = db ? "Loading the latest products from BUYORA." : "Preview mode — sample products are shown until Supabase is connected.";
  if(db){
    const {data,error}=await db.from("products").select("id,name,description,category,price,image_url,stock,active,created_at").eq("active",true).order("created_at",{ascending:false});
    if(!error){products=data||[];} else {console.error(error);products=demoProducts;}
  } else products=demoProducts;
  renderProducts();
}
function filteredProducts(){
  let list=products.filter(p=>selectedCategory==="all"||p.category===selectedCategory);
  const term=$("searchInput").value.trim().toLowerCase();
  if(term)list=list.filter(p=>(p.name+" "+(p.category||"")+" "+(p.description||"")).toLowerCase().includes(term));
  const sort=$("sortSelect").value;
  if(sort==="price-low")list.sort((a,b)=>a.price-b.price);
  if(sort==="price-high")list.sort((a,b)=>b.price-a.price);
  if(sort==="newest")list.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
  return list;
}
function renderProducts(){
  const list=filteredProducts();
  $("productGrid").innerHTML=list.length?list.map(p=>`
  <article class="product-card">
    <div class="product-image"><img src="${safeText(p.image_url||"assets/product-placeholder.png")}" alt="${safeText(p.name)}" loading="lazy" onerror="this.src='https://placehold.co/600x700/17101f/ffffff?text=BUYORA'">
    ${p.stock>0&&p.stock<=5?'<span class="product-tag">LOW STOCK</span>':''}</div>
    <div class="product-info"><span class="product-category">${safeText(p.category||"BUYORA")}</span>
    <h3>${safeText(p.name)}</h3><div class="product-price">${money(p.price)}</div>
    <div class="product-stock">${p.stock>0?`${p.stock} available`:"Out of stock"}</div>
    <button class="add-button" data-add="${safeText(p.id)}" ${p.stock<=0?"disabled":""}>${p.stock>0?"ADD TO CART +":"OUT OF STOCK"}</button></div>
  </article>`).join(""):'<div class="empty-state">No products found. Try another search or category.</div>';
}
function renderCart(){
  $("cartCount").textContent=cartCount();
  $("cartItems").innerHTML=cart.length?cart.map((item,index)=>`
    <div class="cart-row"><img src="${safeText(item.image_url)}" alt="">
    <div><h4>${safeText(item.name)}</h4><small>${money(item.price)}</small>
    <div class="qty-controls"><button data-qty="${index}" data-delta="-1">−</button><span>${item.qty}</span><button data-qty="${index}" data-delta="1">+</button></div></div>
    <button class="remove-item" data-remove="${index}" aria-label="Remove">×</button></div>`).join(""):'<div class="empty-state">Your cart is empty.<br>Find something you love.</div>';
  const total=cart.reduce((sum,item)=>sum+item.price*item.qty,0);
  $("cartSubtotal").textContent=money(total);$("checkoutTotal").textContent=money(total);
  $("checkoutButton").disabled=!cart.length;
}
function addToCart(id){
  const product=products.find(p=>String(p.id)===String(id));
  if(!product)return;
  const found=cart.find(x=>String(x.id)===String(id));
  if(found)found.qty=Math.min(found.qty+1,Number(product.stock)||99);
  else cart.push({...product,qty:1});
  saveCart();toast("Added to your BUYORA cart.");
}
function setAuthMode(mode){
  authMode=mode;
  document.querySelectorAll("[data-auth-mode]").forEach(b=>b.classList.toggle("active",b.dataset.authMode===mode));
  $("nameField").classList.toggle("hidden",mode!=="signup");
  $("authTitle").textContent=mode==="signup"?"Create your account":"Your account";
  $("authSubmit").textContent=mode==="signup"?"CREATE ACCOUNT":"SIGN IN";
  $("authMessage").textContent="";
}
async function refreshAuth(){
  if(!db)return;
  const {data}=await db.auth.getSession();
  currentUser=data.session?.user||null;
  $("accountButton").innerHTML=currentUser?'<i class="fa-regular fa-user"></i><span>My account</span>':'<i class="fa-regular fa-user"></i><span>Account</span>';
  $("signOutButton").classList.toggle("hidden",!currentUser);
}
async function handleAuth(event){
  event.preventDefault();
  if(!db){$("authMessage").textContent="Supabase is not connected yet. Your account will be enabled after setup.";return;}
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  $("authSubmit").disabled=true;
  let result;
  if(authMode==="signup")result=await db.auth.signUp({email,password,options:{data:{full_name:$("authName").value.trim()}}});
  else result=await db.auth.signInWithPassword({email,password});
  $("authSubmit").disabled=false;
  if(result.error){$("authMessage").textContent=result.error.message;return;}
  $("authMessage").textContent=authMode==="signup"?"Account created. Check your email if confirmation is enabled, then sign in.":"You are signed in.";
  await refreshAuth();
  if(authMode==="login")setTimeout(()=>closeModal("accountModal"),700);
}
async function beginCheckout(){
  if(!cart.length)return;
  if(!db){toast("Checkout will be enabled after Supabase setup.",true);return;}
  await refreshAuth();
  if(!currentUser){closeCart();openModal("accountModal");$("authMessage").textContent="Please sign in or create an account before checkout.";return;}
  $("shippingEmail").value=currentUser.email||"";
  $("shippingName").value=currentUser.user_metadata?.full_name||"";
  closeCart();openModal("checkoutModal");
}
async function placeOrder(event){
  event.preventDefault();
  if(!db||!currentUser){$("checkoutMessage").textContent="Please sign in before placing an order.";return;}
  const items=cart.map(item=>({product_id:item.id,quantity:item.qty}));
  const shipping={
    full_name:$("shippingName").value.trim(),email:$("shippingEmail").value.trim(),
    phone:$("shippingPhone").value.trim(),address:$("shippingAddress").value.trim(),
    city:$("shippingCity").value.trim(),province:$("shippingProvince").value
  };
  const button=$("checkoutForm").querySelector("button[type=submit]");
  button.disabled=true;button.textContent="PLACING ORDER...";
  const {data,error}=await db.rpc("place_order",{p_items:items,p_shipping:shipping});
  button.disabled=false;button.innerHTML='PLACE ORDER <i class="fa-solid fa-arrow-right"></i>';
  if(error){$("checkoutMessage").textContent=error.message;return;}
  cart=[];saveCart();closeModal("checkoutModal");
  toast("Your order was placed. Order number: "+(data||"created"));
}
async function loadOrders(){
  openModal("ordersModal");
  if(!db){$("ordersList").textContent="Order history will be available after Supabase setup.";return;}
  await refreshAuth();
  if(!currentUser){$("ordersList").textContent="Please sign in to view your orders.";return;}
  const {data,error}=await db.from("orders").select("id,created_at,status,total_amount,payment_status").order("created_at",{ascending:false});
  if(error){$("ordersList").textContent=error.message;return;}
  $("ordersList").innerHTML=data.length?data.map(o=>`<div class="order-card"><strong>Order #${safeText(String(o.id).slice(0,8).toUpperCase())}</strong><p>${new Date(o.created_at).toLocaleString("en-ZA")}</p><p>Total: ${money(o.total_amount)} · ${safeText(o.status)} · Payment: ${safeText(o.payment_status)}</p></div>`).join(""):"You have no orders yet.";
}

document.addEventListener("click",e=>{
  const add=e.target.closest("[data-add]");if(add)addToCart(add.dataset.add);
  const qty=e.target.closest("[data-qty]");if(qty){const i=Number(qty.dataset.qty);cart[i].qty+=Number(qty.dataset.delta);if(cart[i].qty<=0)cart.splice(i,1);saveCart();}
  const remove=e.target.closest("[data-remove]");if(remove){cart.splice(Number(remove.dataset.remove),1);saveCart();}
  const cat=e.target.closest("[data-category]");if(cat){selectedCategory=cat.dataset.category;document.querySelectorAll("[data-category]").forEach(b=>b.classList.toggle("active",b===cat));renderProducts();$("products").scrollIntoView({behavior:"smooth"});}
  const mode=e.target.closest("[data-auth-mode]");if(mode)setAuthMode(mode.dataset.authMode);
  const close=e.target.closest("[data-close]");if(close)closeModal(close.dataset.close);
});
$("searchForm").addEventListener("submit",e=>{e.preventDefault();renderProducts();$("products").scrollIntoView({behavior:"smooth"});});
$("searchInput").addEventListener("input",renderProducts);
$("sortSelect").addEventListener("change",renderProducts);
$("accountButton").addEventListener("click",()=>{setAuthMode("login");openModal("accountModal");});
$("signOutButton").addEventListener("click",async()=>{if(db)await db.auth.signOut();currentUser=null;await refreshAuth();toast("Signed out.");});
$("authForm").addEventListener("submit",handleAuth);
$("checkoutButton").addEventListener("click",beginCheckout);
$("checkoutForm").addEventListener("submit",placeOrder);
$("ordersLink").addEventListener("click",e=>{e.preventDefault();loadOrders();});
document.querySelectorAll(".cart-open").forEach(b=>b.addEventListener("click",openCart));
$("closeCart").addEventListener("click",closeCart);
$("overlay").addEventListener("click",()=>{closeCart();["accountModal","checkoutModal","ordersModal"].forEach(closeModal);});
$("mobileMenu").addEventListener("click",()=>$("mainNav").classList.toggle("open"));
$("year").textContent=new Date().getFullYear();
renderCart();
loadProducts();
if(db){refreshAuth();db.auth.onAuthStateChange(()=>refreshAuth());}
})();