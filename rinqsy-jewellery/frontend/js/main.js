 (async () => {
const $=(s,r=document)=>r.querySelector(s); const page=document.body.dataset.page;
let products=window.RINQSY_PRODUCTS||[];
let inventoryAvailable=false;
const header=$('#site-header'), footer=$('#site-footer');
const themeStyles=document.createElement('link');
themeStyles.rel='stylesheet';
themeStyles.href='/css/theme.css';
document.head.append(themeStyles);
const cartDialogStyles=document.createElement('link');
cartDialogStyles.rel='stylesheet';
cartDialogStyles.href='/css/cart-dialog.css';
document.head.append(cartDialogStyles);
if(header){
    header.className='site-header';
    header.innerHTML=`<div class="header-inner"><button class="menu-toggle" aria-label="Open navigation">☰</button><a class="brand" href="shop.html"><img src="assets/images/rinqsy-logo.webp" alt="Rinqsy Jewellery official logo"></a><nav class="nav"><a href="index.html">Home</a><a href="new-arrivals.html">New Arrival</a><a href="jewellery.html">Jewellery</a><a href="watches.html">Watches</a><a href="sale.html">Sale</a></nav><div class="header-actions"><a class="icon-link" href="login.html">♙ <span class="account-label">Account</span></a><a class="icon-link" href="wishlist.html">♡ <span class="count" id="wish-count">0</span></a><a class="icon-link" href="cart.html">Bag <span class="count" id="cart-count">0</span></a></div></div>`;
    const menuToggle=$('.menu-toggle',header), nav=$('.nav',header);
    nav.id='primary-navigation';
    menuToggle.type='button';
    menuToggle.setAttribute('aria-controls',nav.id);
    menuToggle.setAttribute('aria-expanded','false');
    const setMenuOpen=isOpen=>{
        nav.classList.toggle('open',isOpen);
        menuToggle.setAttribute('aria-expanded',String(isOpen));
        menuToggle.setAttribute('aria-label',isOpen?'Close navigation':'Open navigation');
    };
    menuToggle.addEventListener('click',()=>setMenuOpen(menuToggle.getAttribute('aria-expanded')!=='true'));
    nav.addEventListener('click',event=>{
        if(event.target instanceof Element&&event.target.closest('a'))setMenuOpen(false);
    });
    document.addEventListener('click',event=>{
        if(!header.contains(event.target))setMenuOpen(false);
    });
    document.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&menuToggle.getAttribute('aria-expanded')==='true'){
            setMenuOpen(false);
            menuToggle.focus();
        }
    });
    window.matchMedia('(min-width: 651px)').addEventListener('change',event=>{
        if(event.matches)setMenuOpen(false);
    });
}
if(footer){
    footer.className='site-footer';
    footer.innerHTML=`<div class="footer-inner" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="footer-col" style="overflow-wrap:anywhere"><h4>Get In Touch</h4><p><strong>Address:</strong> 111, Block 5, Shah Faisal Colony, Karachi</p><p><strong>Email:</strong> rinqsysupport@gmail.com</p><p><strong>Phone:</strong> +92 332 2958298</p></div><div class="footer-col"><h4>Information</h4><a href="about.html">About Us</a><a href="contact.html">Contact Us</a><a href="policies/terms.html">Terms &amp; Conditions</a><a href="policies/privacy-policy.html">Privacy Policy</a><a href="policies/return-policy.html">Refund &amp; Exchange</a></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} Rinqsy Jewellery. All rights reserved.</span><span>Elegance in Every Detail</span></div>`;
}
const money=n=>'Rs. '+Number(n).toLocaleString('en-PK');
function toast(msg){const t=$('#toast');if(!t)return;t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
window.rinqsyToast=toast;
const cartDialog=document.createElement('dialog');
cartDialog.className='cart-dialog';
cartDialog.setAttribute('aria-labelledby','cart-dialog-title');
cartDialog.innerHTML='<h2 id="cart-dialog-title">Added to your bag</h2><p class="cart-dialog-message"></p><div class="cart-dialog-actions"><button class="btn cart-dialog-continue" type="button">Continue shopping</button><button class="btn btn-gold cart-dialog-view" type="button">View Cart</button></div>';
document.body.append(cartDialog);
cartDialog.querySelector('.cart-dialog-continue').addEventListener('click',()=>cartDialog.close());
let dialogDestination='cart.html';
cartDialog.querySelector('.cart-dialog-view').addEventListener('click',()=>{location.href=dialogDestination});
function showDialog(title,message,action,destination){$('#cart-dialog-title').textContent=title;$('.cart-dialog-message').textContent=message;$('.cart-dialog-view').textContent=action;dialogDestination=destination;cartDialog.showModal()}
function showCartDialog(name){showDialog('Added to your bag',`${name} has been added to your bag.`,'View Cart','cart.html')}
function showWishlistDialog(name){showDialog('Added to your wishlist',`${name} has been saved to your wishlist.`,'View Wishlist','wishlist.html')}
function get(key){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}} function set(key,v){localStorage.setItem(key,JSON.stringify(v));updateCounts()}
function updateCounts(){$('#cart-count')&&($('#cart-count').textContent=get('rinqsy-cart').reduce((n,x)=>n+x.qty,0));$('#wish-count')&&($('#wish-count').textContent=get('rinqsy-wishlist').length)}
window.rinqsyCart={get, set, add(id){if(!inventoryAvailable){toast('Live inventory is unavailable. Please try again later.');return}let product=products.find(p=>p.id===id);if(!product||product.stock<1){toast('This item is currently out of stock.');return}let c=get('rinqsy-cart'),x=c.find(p=>p.id===id);if(x&&x.qty>=product.stock){toast(`Only ${product.stock} available.`);return}x?x.qty++:c.push({id,qty:1});set('rinqsy-cart',c);showCartDialog(product.name)}};
window.rinqsyWishlist={toggle(id){let w=get('rinqsy-wishlist');w.includes(id)?w=w.filter(x=>x!==id):w.push(id);set('rinqsy-wishlist',w);if(w.includes(id))showWishlistDialog(products.find(p=>p.id===id)?.name||'Your item');else toast('Removed from your wishlist.')}};
function card(p){const unavailable=!inventoryAvailable||p.stock<1;return `<article class="product-card"><div class="product-image"><a href="product-details.html?id=${p.id}"><img loading="lazy" src="${p.image}" alt="${p.name}"></a><span class="product-tag">${p.discountPercent?p.discountPercent+'% off':p.tag||'Rinqsy edit'}</span><button class="wish-btn" data-wish="${p.id}" aria-label="Add ${p.name} to wishlist">♡</button></div><div class="product-info"><h3><a href="product-details.html?id=${p.id}">${p.name}</a></h3><div class="price">${money(p.price)} ${p.oldPrice?`<span class="old-price">${money(p.oldPrice)}</span>`:''}</div><div class="product-actions"><button class="btn btn-gold" data-add="${p.id}" ${unavailable?'disabled':''}>${!inventoryAvailable?'Stock unavailable':p.stock<1?'Out of stock':'Add to bag'}</button><a class="btn" style="border:1px solid var(--line)" href="product-details.html?id=${p.id}">Details</a></div></div></article>`}
function renderProducts(list,target){if(!target)return;target.innerHTML=list.length?list.map(card).join(''):'<p class="empty-state">No products found. Please try another selection.</p>';target.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>rinqsyCart.add(b.dataset.add));target.querySelectorAll('[data-wish]').forEach(b=>b.onclick=()=>rinqsyWishlist.toggle(b.dataset.wish))}
try{
    const response=await fetch('/api/products');
    const liveProducts=await response.json();
    if(!response.ok||!Array.isArray(liveProducts))throw new Error(liveProducts.message||'Live inventory is unavailable.');
    products=liveProducts;
    inventoryAvailable=true;
}catch(error){
    console.error(`Live product inventory could not be loaded: ${error.message}`);
}
if(page==='home'){
    const newArrivals=products.filter(p=>p.tag==='New');
    const newWatches=newArrivals.filter(p=>p.category==='watches');
    const newJewellery=newArrivals.filter(p=>p.category!=='watches');
    renderProducts([...newJewellery.slice(0,newWatches.length?3:4),...newWatches.slice(0,1)],$('#home-new-products'));
    renderProducts(products.filter(p=>p.tag==='Bestseller').concat(products.filter(p=>p.tag==='Popular')).slice(0,4),$('#home-best-products'));
}
if(['shop','jewellery','watches','sale','earrings','necklaces','bracelets','rings','new','best'].includes(page)){
const content=$('#page-content');if(content){let category=['earrings','necklaces','bracelets','rings'].includes(page)?page:null;let list=products.filter(p=>!category||p.category===category);if(page==='jewellery')list=products.filter(p=>p.category!=='watches');if(page==='watches')list=products.filter(p=>p.category==='watches');if(page==='sale')list=products.filter(p=>p.saleFeatured&&p.discountPercent>0&&p.oldPrice>p.price);if(page==='new')list=products.filter(p=>p.tag==='New');if(page==='best')list=products.filter(p=>['Bestseller','Popular'].includes(p.tag));content.className='page-content';content.innerHTML=`<div class="shop-toolbar"><input id="product-search" placeholder="Search jewellery..."><select id="sort-products" aria-label="Sort products"><option value="default">Sort: Featured</option><option value="low">Price: Low to High</option><option value="high">Price: High to Low</option><option value="name">Name: A to Z</option></select><span id="product-result-count"></span></div><div id="catalogue-grid" class="product-grid"></div>`;const draw=()=>{let q=$('#product-search').value.toLowerCase(),sort=$('#sort-products').value,filtered=list.filter(p=>p.name.toLowerCase().includes(q));if(sort==='low')filtered.sort((a,b)=>a.price-b.price);if(sort==='high')filtered.sort((a,b)=>b.price-a.price);if(sort==='name')filtered.sort((a,b)=>a.name.localeCompare(b.name));$('#product-result-count').textContent=filtered.length+' pieces';renderProducts(filtered,$('#catalogue-grid'))};$('#product-search').oninput=draw;$('#sort-products').onchange=draw;draw();}}
if(page==='product'){
    const p=products.find(x=>x.id===new URLSearchParams(location.search).get('id'))||products[0];
    const c=$('#page-content');
    c.className='page-content';
    c.innerHTML=`<div class="checkout-layout"><img src="${p.image}" alt="${p.name}" style="width:100%;max-height:560px;object-fit:cover"><div><span class="eyebrow">RINQSY COLLECTION</span><h1 style="font-family:'Playfair Display';font-size:42px">${p.name}</h1><p class="price">${money(p.price)} ${p.oldPrice?`<span class="old-price">${money(p.oldPrice)}</span>`:''}</p><p style="color:var(--muted);line-height:1.9">${p.description}</p><p>Availability: ${!inventoryAvailable?'Currently unavailable':p.stock>0?`${p.stock} in stock`:'Out of stock'}</p><label>Quantity <input id="detail-qty" type="number" min="1" max="${p.stock}" value="1" style="padding:10px;width:75px;border:1px solid var(--line)"></label><div class="product-actions"><button class="btn btn-gold" id="detail-add" ${!inventoryAvailable||p.stock<1?'disabled':''}>Add to bag</button><button class="btn" id="detail-wish" style="border:1px solid var(--line)">♡ Wishlist</button></div><p style="font-size:12px;color:var(--muted)">Cash on Delivery · Rs. 250 standard delivery · Free delivery on eligible orders of Rs. 5,000+</p></div></div>`;
    $('#detail-add').onclick=()=>{
        if(!inventoryAvailable||p.stock<1){toast('Live stock is unavailable. Please try again later.');return}
        const qty=Math.max(1,Math.min(p.stock,Number($('#detail-qty').value)||1));
        const cart=get('rinqsy-cart');
        const item=cart.find(i=>i.id===p.id);
        if(item&&item.qty+qty>p.stock){toast(`Only ${p.stock} available.`);return}
        item?item.qty+=qty:cart.push({id:p.id,qty});
        set('rinqsy-cart',cart);
        showCartDialog(p.name);
    };
    $('#detail-wish').onclick=()=>rinqsyWishlist.toggle(p.id);
}
if(page==='wishlist'){const c=$('#page-content');c.className='page-content';let draw=()=>{let ids=get('rinqsy-wishlist'),items=products.filter(p=>ids.includes(p.id));renderProducts(items,c);if(!items.length)c.innerHTML='<div class="empty-state"><h2>Your wishlist is waiting</h2><p>Save the pieces you love and find them here.</p><a class="btn btn-gold" href="shop.html">Explore jewellery</a></div>'};draw();}
if(page==='cart'){const c=$('#page-content');c.className='page-content';function draw(){let cart=get('rinqsy-cart'),items=cart.map(i=>({...products.find(p=>p.id===i.id),qty:i.qty})).filter(p=>p.id),subtotal=items.reduce((n,p)=>n+p.price*p.qty,0),delivery=subtotal>=5000?0:(subtotal?250:0);c.innerHTML=items.length?`<div class="cart-layout"><div>${items.map(p=>`<div class="cart-item"><img src="${p.image}" alt="${p.name}"><div><b>${p.name}</b><p>${money(p.price)}</p><div class="qty-control"><button data-dec="${p.id}">−</button><span>${p.qty}</span><button data-inc="${p.id}" ${p.qty>=p.stock?'disabled':''}>+</button><button data-remove="${p.id}" style="border:0;color:#986d43">Remove</button></div></div><strong>${money(p.price*p.qty)}</strong></div>`).join('')}</div><aside class="summary-card"><h3>Order summary</h3><div class="summary-row"><span>Subtotal</span><b>${money(subtotal)}</b></div><div class="summary-row"><span>Delivery</span><b>${delivery?money(delivery):'Free'}</b></div><div class="summary-row summary-total"><span>Total</span><b>${money(subtotal+delivery)}</b></div><p style="font-size:11px;color:var(--muted)">${subtotal>=5000?'You qualify for free delivery.':'Add '+money(Math.max(0,5000-subtotal))+' more for free delivery.'}</p><a class="btn btn-gold" style="width:100%" href="checkout.html">Proceed to checkout</a></aside></div>`:'<div class="empty-state"><h2>Your bag is feeling light.</h2><p>Explore the collection and find something you love.</p><a class="btn btn-gold" href="shop.html">Continue shopping</a></div>';
c.querySelectorAll('[data-inc],[data-dec],[data-remove]').forEach(b=>b.onclick=()=>{let arr=get('rinqsy-cart'),id=b.dataset.inc||b.dataset.dec||b.dataset.remove,x=arr.find(i=>i.id===id);if(b.dataset.remove)arr=arr.filter(i=>i.id!==id);else if(x){x.qty+=b.dataset.inc?1:-1;if(x.qty<1)arr=arr.filter(i=>i.id!==id);let prod=products.find(p=>p.id===id);if(prod&&x)x.qty=Math.min(x.qty,prod.stock)}set('rinqsy-cart',arr);draw()})}draw();}
if(page==='checkout'){
    const c=$('#page-content');
    c.className='page-content';
    const cart=get('rinqsy-cart');
    const items=inventoryAvailable?cart.map(item=>({...products.find(product=>product.id===item.id),qty:item.qty})).filter(product=>product.id):[];
    const subtotal=items.reduce((total,product)=>total+product.price*product.qty,0);
    const delivery=subtotal>=5000?0:(subtotal?250:0);
    c.innerHTML=items.length?`<div class="checkout-layout"><form class="form-card" id="checkout-form"><h2>Delivery details</h2><label>Full name *<input name="name" required></label><label>Mobile number *<input name="phone" required pattern="[0-9+\\- ]{10,16}" placeholder="03XXXXXXXXX"></label><label>Email address *<input type="email" name="email" autocomplete="email" required></label><label>Province *<select name="province" required><option value="">Select province</option><option>Sindh</option><option>Punjab</option><option>Khyber Pakhtunkhwa</option><option>Balochistan</option><option>Islamabad Capital Territory</option><option>Gilgit-Baltistan</option><option>Azad Jammu and Kashmir</option></select></label><label>City *<input name="city" required></label><label>Complete address *<textarea name="address" required></textarea></label><label>Postal code (optional)<input name="postalCode"></label><label>Order notes (optional)<textarea name="notes"></textarea></label><div><b>Payment method</b><p>Cash on Delivery (COD) only</p></div><button class="btn btn-gold">Place Order</button><p id="checkout-message" aria-live="polite"></p></form><aside class="summary-card"><h2>Your order</h2>${items.map(product=>`<div class="summary-row"><span>${product.name} × ${product.qty}</span><b>${money(product.price*product.qty)}</b></div>`).join('')}<div class="summary-row"><span>Subtotal</span><b>${money(subtotal)}</b></div><div class="summary-row"><span>Delivery</span><b>${delivery?money(delivery):'Free'}</b></div><div class="summary-row summary-total"><span>Total payable</span><b>${money(subtotal+delivery)}</b></div></aside></div>`:!inventoryAvailable&&cart.length?'<div class="empty-state"><h2>Live inventory is unavailable</h2><p>Please try again later. Your bag has been kept.</p></div>':'<div class="empty-state"><h2>Your bag is empty</h2><a class="btn btn-gold" href="shop.html">Shop jewellery</a></div>';
    const phoneField=$('#checkout-form [name="phone"]');
    if(phoneField){phoneField.pattern='03[0-9]{9}';phoneField.minLength=11;phoneField.maxLength=11;phoneField.inputMode='numeric';phoneField.autocomplete='tel';phoneField.title='Enter an 11-digit Pakistani mobile number beginning with 03.'}
    const emailField=$('#checkout-form [name="email"]');
    if(emailField){emailField.pattern='[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}';emailField.title='Enter a valid email address, such as name@example.com.'}

    $('#checkout-form')?.addEventListener('submit',async event=>{
        event.preventDefault();
        const form=Object.fromEntries(new FormData(event.target));
        const payload={...form,items:items.map(product=>({productId:product.id,name:product.name,quantity:product.qty,price:product.price})),subtotal,delivery,total:subtotal+delivery,paymentMethod:'COD'};

        try{
            const response=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
            const result=await response.json();
            if(!response.ok)throw Error(result.message||'Order could not be placed.');

            localStorage.removeItem('rinqsy-cart');
            c.innerHTML='<div class="empty-state"><h2>Thank you for shopping with Rinqsy Jewellery.</h2><p>Your order has been received successfully.</p><h3 id="order-number"></h3><p>Payment: Cash on Delivery</p><p id="order-email-status"></p><a class="btn btn-gold" href="shop.html">Continue shopping</a></div>';
            $('#order-number').textContent=`Order number: ${result.orderNumber}`;

            const emailStatus=result.emailStatus||{};
            let emailNotice='Your order was received, but email notifications could not be sent. Please save your order number.';
            if(emailStatus.customerSent&&emailStatus.adminSent)emailNotice='Your order confirmation and store notification were emailed.';
            else if(emailStatus.customerSent)emailNotice='Your order confirmation was emailed, but the store notification could not be sent automatically.';
            else if(emailStatus.adminSent)emailNotice='The store was notified, but your email confirmation could not be sent. Please save your order number.';
            $('#order-email-status').textContent=emailNotice;
        }catch(error){
            $('#checkout-message').textContent=error.message.includes('fetch')
                ?'Please start the website server and ensure MongoDB is connected before placing an order.'
                :error.message;
        }
    });
}
if(page==='login'||page==='register'){let c=$('#page-content');c.className='page-content';c.innerHTML=`<form id="auth-form" class="form-card" style="max-width:480px;margin:auto"><h2>${page==='login'?'Welcome back':'Create your Rinqsy account'}</h2>${page==='register'?'<label>Full name<input name="name" required></label>':''}<label>Email address<input type="email" name="email" required></label><label>Password<input type="password" name="password" minlength="8" required></label><button class="btn btn-gold">${page==='login'?'Sign in':'Create account'}</button><p id="auth-message" aria-live="polite"></p><a class="text-link" href="${page==='login'?'register.html':'login.html'}">${page==='login'?'Create an account':'Already registered? Sign in'}</a></form>`;$('#auth-form').onsubmit=async e=>{e.preventDefault();let data=Object.fromEntries(new FormData(e.target));try{let r=await fetch('/api/auth/'+(page==='login'?'login':'register'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),d=await r.json();if(!r.ok)throw Error(d.message);localStorage.setItem('rinqsy-token',d.token);$('#auth-message').textContent=page==='login'?'Welcome back! We are happy to have you here.':'Welcome to Rinqsy Jewellery! Your account has been created successfully.';setTimeout(()=>location.href='account.html',800)}catch(err){$('#auth-message').textContent=err.message||'Please try again.'}}}
if(page==='account'){let c=$('#page-content');c.className='page-content';let token=localStorage.getItem('rinqsy-token');c.innerHTML=token?'<div class="empty-state"><h2>Welcome to your account</h2><p>Your account is ready. Order history will appear here as orders are associated with your account.</p><button class="btn btn-gold" id="logout">Log out</button></div>':'<div class="empty-state"><h2>Please sign in to view your account.</h2><a class="btn btn-gold" href="login.html">Sign in</a></div>';$('#logout')?.addEventListener('click',()=>{localStorage.removeItem('rinqsy-token');location.reload()})}
if(page==='about'){let c=$('#page-content');c.className='page-content';c.innerHTML='<article class="policy-content"><h2>Elegance in Every Detail</h2><p>Rinqsy Jewellery is an artificial jewellery boutique created for those who love thoughtful details, timeless shine and personal style. Explore earrings, necklaces, bracelets and rings selected to complement everyday moments and special occasions.</p><p>Our goal is to make discovering jewellery simple, welcoming and convenient for customers across Pakistan.</p></article>'}
if(page==='contact'){let c=$('#page-content');c.className='page-content';c.innerHTML='<form class="form-card" id="contact-form" style="max-width:620px;margin:auto"><h2>We would love to hear from you.</h2><label>Your name<input required maxlength="100" name="name"></label><label>Email<input type="email" required name="email"></label><label>Message<textarea required maxlength="5000" name="message"></textarea></label><button class="btn btn-gold" type="submit">Send message</button><p id="contact-msg" aria-live="polite"></p></form>';$('#contact-form').onsubmit=async e=>{e.preventDefault();const form=e.target;const button=form.querySelector('button[type="submit"]');const message=$('#contact-msg');const data=Object.fromEntries(new FormData(form));button.disabled=true;button.textContent='Sending...';message.textContent='';try{const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await response.json();if(!response.ok)throw Error(result.message||'Oops! Please try sending your enquiry again.');message.textContent=result.message;form.reset()}catch(error){message.textContent=error.message||'Oops! Please try sending your enquiry again.'}finally{button.disabled=false;button.textContent='Send message'}}}
if(page==='faq'){let c=$('#page-content');c.className='page-content';c.innerHTML='<article class="policy-content"><h2>Which payment methods are accepted?</h2><p>Cash on Delivery is the only payment method currently offered.</p><h2>How much is delivery?</h2><p>Standard delivery is Rs. 250. Eligible orders of Rs. 5,000 or more qualify for free delivery.</p><h2>Where do you deliver?</h2><p>Across courier-serviceable locations in Pakistan.</p><h2>How can I ask about an order?</h2><p>Use the Contact Us page. Live chat and notification providers need to be connected before launch.</p></article>'}
$('#newsletter-form')?.addEventListener('submit',async e=>{e.preventDefault();let email=new FormData(e.target).get('email');try{let r=await fetch('/api/newsletter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email})}),d=await r.json();if(!r.ok)throw Error(d.message);$('#newsletter-message').textContent='Thank you for subscribing! Stay connected with Rinqsy for exciting updates.';e.target.reset()}catch(err){$('#newsletter-message').textContent=err.message.includes('fetch')?'Newsletter service is unavailable until the backend is running.':err.message}});
if(page==='policy'){document.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href');if(h&&!h.startsWith('http')&&!h.startsWith('#')&&!h.startsWith('/'))a.setAttribute('href','/'+h)});document.querySelectorAll('img[src]').forEach(i=>{const v=i.getAttribute('src');if(v&&!v.startsWith('http')&&!v.startsWith('/'))i.setAttribute('src','/'+v)});}
updateCounts();
const chatbotScript=document.createElement('script');
chatbotScript.src='/js/chatbot.js';
chatbotScript.defer=true;
document.head.append(chatbotScript);
})();
