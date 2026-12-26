import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import CartIcon from '../components/CartIcon';
import { useShop } from '../context/useShop';
import { checkBakongOrderPayment, fetchMyContactMessages, fetchOrder, replyToMyContactMessage, requestEmailOtp, requestPasswordResetOtp, resetPassword, submitContactMessage, validateCoupon, verifyEmailOtp, verifyPasswordResetOtp } from '../services/api';
import { getProductImageUrl } from '../utils/productImage';
import { TranslateTree } from '../context/LanguageProvider';
import { useLanguage } from '../context/useLanguage';
import { QRCodeSVG } from 'qrcode.react';

const money = (amount) => `$${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const getShippingFee = (subtotal) =>
  subtotal >= 1 && subtotal < 300 ? 2 : 0;

function PageIntro({ eyebrow, title, description }) {
  return <header className="page-intro"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</header>;
}

function SocialIcon({ platform }) {
  if (platform === 'Facebook') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" /></svg>;
  }
  if (platform === 'Telegram') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m20.7 4.2-3.1 15c-.2 1.1-.9 1.3-1.8.8l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L5 12.6l-4.9-1.5c-1.1-.3-1.1-1.1.2-1.6L19.4 2c.9-.3 1.7.2 1.3 2.2Z" /></svg>;
  }
  if (platform === 'TikTok') {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.8 7.2a5.7 5.7 0 0 1-3.4-1.1v8.2a5.8 5.8 0 1 1-5-5.7v3.2a2.7 2.7 0 1 0 1.8 2.5V2.5h3.2c.2 2 1.5 3.5 3.4 3.9v.8Z" /></svg>;
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 7a3 3 0 0 0-2.1-2.1C19.5 4.4 12 4.4 12 4.4s-7.5 0-9.4.5A3 3 0 0 0 .5 7 31 31 0 0 0 0 12a31 31 0 0 0 .5 5 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-5 31 31 0 0 0-.5-5ZM9.6 15.8V8.2l6.3 3.8-6.3 3.8Z" /></svg>;
}

const socialPlatforms = [
  { name: 'Facebook', url: 'https://www.facebook.com/share/1eKeZuuZTz/' },
  { name: 'Telegram', url: 'https://t.me/phonekh2026' },
  { name: 'TikTok', url: 'https://www.tiktok.com/@phonekh2026?is_from_webapp=1&sender_device=pc' },
  { name: 'YouTube', url: 'https://www.youtube.com/@phonekh2026' },
];

async function prepareProfileImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('សូមជ្រើសរើសរូបភាព JPEG, PNG ឬ WebP។');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('រូបភាពដើមមិនអាចធំជាង 10 MB បានទេ។');
  }
  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('មិនអាចអានរូបភាពដែលបានជ្រើសរើសទេ។');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const encodedImage = dataUrl.split(',')[1] || '';
    const imageSize = Math.floor(encodedImage.length * 3 / 4);
    if (imageSize > 1024 * 1024) throw new Error('មិនអាចបង្រួមរូបភាពឲ្យតូចជាង 1 MB បានទេ។ សូមជ្រើសរូបផ្សេង។');
    return dataUrl;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export function ProductsPage({ search = false, categoryDefault = '' }) {
  const { products, addToCart, loading } = useShop();
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') || '';
  const category = params.get('category') || categoryDefault || 'all';
  const sort = params.get('sort') || 'featured';
  const filtered = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLocaleLowerCase();
    const matches = products.filter((product) => {
      const searchableFields = [
        product.name,
        product.sku,
        product.brand,
        product.category,
        product.description,
        product.storage,
        product.ram,
        ...(product.colors || []),
      ];
      const queryMatches = !normalizedKeyword || searchableFields.some((field) => String(field || '').toLocaleLowerCase().includes(normalizedKeyword));
      const categoryMatches = category === 'all' || product.category === category;
      return queryMatches && categoryMatches;
    });
    if (sort === 'price-asc') matches.sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === 'price-desc') matches.sort((a, b) => Number(b.price) - Number(a.price));
    return matches;
  }, [products, keyword, category, sort]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === 'all' || !value) next.delete(key);
    else next.set(key, value);
    setParams(next);
  };
  const clearFilters = () => {
    const next = new URLSearchParams();
    if (keyword) next.set('q', keyword);
    setParams(next);
  };
  const categoryTitle = category === 'Smartphone' ? 'ទូរស័ព្ទ' : category === 'Chargers' ? 'ឆ្នាំងសាក' : category === 'Accessories' ? 'គ្រឿងបន្លាស់' : 'ផលិតផលទាំងអស់';

  return (
    <TranslateTree><main className="content-wrap listing-page">
      {!search && <PageIntro title={categoryTitle} description="" />}
      {!search && <nav className="product-category-tabs" aria-label="ប្រភេទផលិតផល">
        <Link className={category === 'Smartphone' ? 'active' : ''} to="/phones">ទូរស័ព្ទ <span>{products.filter((product) => product.category === 'Smartphone').length}</span></Link>
        <Link className={category === 'Chargers' ? 'active' : ''} to="/chargers">ឆ្នាំងសាក <span>{products.filter((product) => product.category === 'Chargers').length}</span></Link>
        <Link className={category === 'Accessories' ? 'active' : ''} to="/products?category=Accessories">គ្រឿងបន្លាស់ <span>{products.filter((product) => product.category === 'Accessories').length}</span></Link>
        <Link className={category === 'all' ? 'active' : ''} to="/products?category=all">ផលិតផលទាំងអស់ <span>{products.length}</span></Link>
      </nav>}
      <div className="listing-layout">
        <section className="listing-results">
          <div className="listing-toolbar"><span>បង្ហាញ <b>{filtered.length}</b> ផលិតផល</span><label>តម្រៀបតាម
            <select value={sort} onChange={(event) => update('sort', event.target.value)}><option value="featured">ពេញនិយម</option><option value="price-asc">តម្លៃ៖ ទាបទៅខ្ពស់</option><option value="price-desc">តម្លៃ៖ ខ្ពស់ទៅទាប</option></select>
          </label></div>
          {loading ? <p className="loading-note">កំពុងទាញផលិតផលពី Database...</p> : filtered.length ? <div className="products-grid">{filtered.map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} />)}</div> : <div className="empty-state"><span>⌕</span><h2>មិនមានផលិតផលត្រូវនឹងការស្វែងរក</h2><p>សូមព្យាយាមប្ដូរពាក្យស្វែងរក ឬម៉ាករបស់អ្នក។</p><button className="button-primary" type="button" onClick={clearFilters}>សម្អាតតម្រង</button></div>}
        </section>
      </div>
    </main></TranslateTree>
  );
}

export function ProductDetailsPage() {
  const { id } = useParams();
  const { products, addToCart, loading } = useShop();
  const product = products.find((item) => item._id === id);
  if (loading) return <TranslateTree><main className="empty-state"><p className="loading-note">កំពុងទាញព័ត៌មានផលិតផល...</p></main></TranslateTree>;
  if (!product) return <TranslateTree><div className="empty-state"><h2>រកមិនឃើញផលិតផល</h2><Link className="button-primary" to="/products">ត្រឡប់ទៅផលិតផល</Link></div></TranslateTree>;
  return <ProductDetails key={product._id} product={product} addToCart={addToCart} />;
}

function ProductDetails({ product, addToCart }) {
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [imageAspectRatio, setImageAspectRatio] = useState(1);
  const [selectedColor, setSelectedColor] = useState(product?.colors?.[0] || '');
  const images = [...new Set([product.image, ...(product.images || [])].filter(Boolean))].slice(0, 4);
  const stock = Number(product.stock || 0);
  const outOfStock = stock <= 0;
  const addSelectedToCart = () => {
    if (outOfStock) return null;
    return addToCart(product, quantity, selectedColor);
  };

  useEffect(() => {
    if (images.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const intervalId = window.setInterval(() => {
      setSelectedImage((index) => (index + 1) % images.length);
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [images.length]);

  return (
    <TranslateTree><main className="content-wrap details-page">
      <nav className="breadcrumbs" aria-label="ទីតាំងបច្ចុប្បន្ន"><Link to="/">ទំព័រដើម</Link><span aria-hidden="true">/</span><Link to="/products">ផលិតផល</Link><span aria-hidden="true">/</span><span className="breadcrumb-current" aria-current="page">{product.name}</span></nav>
      <div className="product-details">
        <div className="detail-gallery">
          <div className="detail-image" data-image-background={product.imageBackground || 'light'} style={{ aspectRatio: imageAspectRatio }}><span className="product-badge">{product.badge || 'មានក្នុងស្តុក'}</span><img src={getProductImageUrl(images[selectedImage] || product.image, 1800)} alt={`${product.name}${selectedColor ? ` - ${selectedColor}` : ''}`} onLoad={({ currentTarget }) => setImageAspectRatio(Math.min(1.25, Math.max(0.8, currentTarget.naturalWidth / currentTarget.naturalHeight)))} /></div>
          {images.length > 1 && <div className="detail-thumbnails" aria-label="រូបភាពផលិតផល">
            {images.map((image, index) => <button className={selectedImage === index ? 'active' : ''} type="button" onClick={() => setSelectedImage(index)} aria-label={`មើលរូបភាព ${index + 1}`} aria-pressed={selectedImage === index} key={`${image}-${index}`}><img src={getProductImageUrl(image, 400)} alt="" /></button>)}
          </div>}
        </div>
        <div className="detail-copy"><span className="eyebrow">{product.brand} · {product.category}</span><h1>{product.name}</h1>{product.sku && <p className="product-sku">SKU: {product.sku}</p>}<div className="detail-rating">★★★★★ <span>{product.rating || 4.8} · មានការវាយតម្លៃពីអតិថិជន</span></div>
          <div className="detail-price">{money(product.price)} {product.oldPrice && <del>{money(product.oldPrice)}</del>}</div>
          <p className="detail-description">{product.description || 'ផលិតផលគុណភាពខ្ពស់ មានការធានាពេញលេញ និងរួចរាល់សម្រាប់ដឹកជញ្ជូន។'}</p>
          {product.colors?.length > 0 && <fieldset className="color-options"><legend>ជ្រើសរើសពណ៌ <span>{selectedColor}</span></legend><div>{product.colors.map((color) => <button className={selectedColor === color ? 'selected' : ''} type="button" onClick={() => { setSelectedColor(color); setSelectedImage(0); }} aria-pressed={selectedColor === color} key={color}>{color}</button>)}</div></fieldset>}
          <div className="spec-grid">
            {product.category === 'Chargers'
              ? <div><small>កម្លាំងសាក / លក្ខណៈ</small><b>{product.storage || '—'}</b></div>
              : product.category === 'Accessories'
                ? <div><small>គ្រឿងបន្លាស់</small><b>{product.storage || '—'}</b></div>
                : <><div><small>អង្គផ្ទុកទិន្នន័យ</small><b>{product.storage || '—'}</b></div><div><small>RAM</small><b>{product.ram || '—'}</b></div></>}
            <div><small>ស្តុក</small><b>{product.stock > 0 ? `${product.stock} គ្រឿង` : 'ទាក់ទងមកយើង'}</b></div>
          </div>
          <div className="detail-buy"><div className="quantity-picker"><button aria-label="បន្ថយចំនួន" disabled={quantity <= 1} onClick={() => setQuantity(Math.max(1, quantity - 1))}>−</button><span>{quantity}</span><button aria-label="បង្កើនចំនួន" disabled={quantity >= stock} onClick={() => setQuantity(Math.min(stock, quantity + 1))}>＋</button></div><button className="button-primary" disabled={outOfStock} onClick={() => addSelectedToCart()}>{outOfStock ? 'អស់ស្តុក' : 'បន្ថែមទៅកន្ត្រក'}</button></div>
          <button className="button-outline full-button" disabled={outOfStock} onClick={async () => { const updated = await addSelectedToCart(); if (updated) navigate('/checkout'); }}>{outOfStock ? 'អស់ស្តុក' : 'ទិញឥឡូវនេះ'}</button>
        </div>
      </div>
    </main></TranslateTree>
  );
}

export function CartPage() {
  const { cart, updateQuantity, removeFromCart, cartTotal, loading, user } = useShop();
  const { language } = useLanguage();
  const [coupon, setCoupon] = useState('');
  const [couponEdited, setCouponEdited] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [discountMinimumSubtotal, setDiscountMinimumSubtotal] = useState(0);
  const [discountCode, setDiscountCode] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const activeCouponCode = couponEdited ? coupon : user?.welcomeCouponCode || coupon;
  const applicableDiscount = cartTotal >= discountMinimumSubtotal ? discount : 0;
  const couponBelowMinimum = Boolean(discountCode) && cartTotal < discountMinimumSubtotal;
  const shipping = getShippingFee(cartTotal - applicableDiscount);
  const applyCoupon = async () => {
    try {
      const validCoupon = await validateCoupon(activeCouponCode, cartTotal, Boolean(user));
      const couponDiscount = validCoupon.discountAmount || Math.round(cartTotal * validCoupon.discountPercent) / 100;
      setDiscount(couponDiscount);
      setDiscountMinimumSubtotal(validCoupon.minimumSubtotal || 0);
      setDiscountCode(validCoupon.code);
      setCouponMessage(`កូដ ${validCoupon.code} ត្រូវបានអនុវត្តដោយជោគជ័យ។`);
    } catch (error) {
      setDiscount(0);
      setDiscountMinimumSubtotal(0);
      setDiscountCode('');
      setCouponMessage(error.message);
    }
  };
  const confirmRemove = (item) => {
    const message = language === 'en'
      ? `Are you sure you want to remove "${item.name}" from your cart?`
      : `តើអ្នកពិតជាចង់ដក "${item.name}" ចេញពីកន្ត្រកមែនទេ?`;
    if (window.confirm(message)) removeFromCart(item);
  };

  return (
    <TranslateTree><main className="content-wrap cart-page"><PageIntro title="កន្ត្រកទំនិញ"/>
      {loading ? <p className="loading-note">កំពុងទាញកន្ត្រកពី Database...</p> : cart.length === 0 ? <div className="empty-state"><span className="empty-state-cart-icon"><CartIcon /></span><h2>កន្ត្រករបស់អ្នកនៅទទេ</h2><p>ស្វែងរកផលិតផលដែលអ្នកចូលចិត្ត ហើយបន្ថែមចូលកន្ត្រក។</p><Link className="button-primary" to="/products">ចាប់ផ្ដើមទិញទំនិញ</Link></div> :
        <div className="cart-layout"><section className="cart-table"><div className="cart-table-head"><span>ផលិតផល</span><span>តម្លៃ</span><span>ចំនួន</span><span>សរុប</span></div>
          {cart.map((item) => <div className="cart-row" key={`${item._id}-${item.selectedColor}`}><div className="cart-product"><Link to={`/products/${item._id}`}><img src={getProductImageUrl(item.image, 320)} alt={item.name} /></Link><div><Link to={`/products/${item._id}`}><b>{item.name}</b></Link><small>{[item.brand, item.storage, item.selectedColor && `ពណ៌ ${item.selectedColor}`].filter(Boolean).join(' · ') || 'ផលិតផលមានគុណភាព'}</small><button type="button" className="remove-link" onClick={() => confirmRemove(item)}>ដកចេញ</button></div></div><span>{money(item.price)}</span><div className="quantity-picker"><button onClick={() => updateQuantity(item, item.quantity - 1)}>−</button><span>{item.quantity}</span><button onClick={() => updateQuantity(item, item.quantity + 1)}>＋</button></div><b>{money(item.price * item.quantity)}</b></div>)}
          <Link className="continue-link" to="/products">បន្តការទិញទំនិញ</Link>
        </section>
        <aside className="order-summary"><h2>សរុបការកុម្ម៉ង់</h2><div className="coupon-box"><label htmlFor="coupon">លេខកូដបញ្ចុះតម្លៃ</label><div><input id="coupon" value={activeCouponCode} onChange={(event) => { setCoupon(event.target.value); setCouponEdited(true); }} placeholder="បញ្ចូលកូដ" /><button type="button" onClick={applyCoupon}>អនុវត្ត</button></div>{user?.welcomeCouponCode && <small>លេខកូដស្វាគមន៍៖ បញ្ចុះ $50 លើសរុបផលិតផលចាប់ពី $500 និងប្រើបាន ២ ដង។</small>}{couponMessage && <small className={discount && !couponBelowMinimum ? 'success-text' : 'error-text'}>{couponBelowMinimum ? `កូដនេះត្រូវការសរុបផលិតផលយ៉ាងតិច ${money(discountMinimumSubtotal)}។` : couponMessage}</small>}</div><div className="summary-line"><span>សរុបរង</span><b>{money(cartTotal)}</b></div>{applicableDiscount > 0 && <div className="summary-line discount-line"><span>បញ្ចុះតម្លៃ{discountCode ? ` (${discountCode})` : ''}</span><b>−{money(applicableDiscount)}</b></div>}<div className="summary-line"><span>ដឹកជញ្ជូន</span><b>{shipping ? money(shipping) : 'ឥតគិតថ្លៃ'}</b></div><div className="summary-total"><span>សរុប</span><b>{money(cartTotal - applicableDiscount + shipping)}</b></div><Link className="button-primary full-button" to={`/checkout${discountCode ? `?coupon=${encodeURIComponent(discountCode)}` : ''}`}>បន្តទៅការទូទាត់</Link></aside></div>}
    </main></TranslateTree>
  );
}

export function CheckoutPage() {
  const { cart, cartTotal, user, placeOrder, loading } = useShop();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [payment, setPayment] = useState('KHQR');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const couponCode = searchParams.get('coupon') || '';
  const currentUserId = user?.id || null;
  const isAuthenticated = Boolean(currentUserId);
  const [validatedCoupon, setValidatedCoupon] = useState(null);
  useEffect(() => {
    if (!couponCode) return;
    let active = true;
    validateCoupon(couponCode, cartTotal, isAuthenticated)
      .then((result) => { if (active) { setValidatedCoupon({ ...result, validatedSubtotal: cartTotal, validatedUserId: currentUserId }); setError(''); } })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [couponCode, cartTotal, isAuthenticated, currentUserId]);
  const coupon = validatedCoupon?.code === couponCode
    && validatedCoupon.validatedSubtotal === cartTotal
    && validatedCoupon.validatedUserId === currentUserId
    ? validatedCoupon
    : null;
  const discount = coupon
    ? coupon.discountAmount || Math.round(cartTotal * coupon.discountPercent) / 100
    : 0;
  const shipping = getShippingFee(cartTotal - discount);
  const submit = async (event) => {
    event.preventDefault();
    if (!cart.length) { setError('សូមបន្ថែមផលិតផលក្នុងកន្ត្រកជាមុន។'); return; }
    const data = new FormData(event.currentTarget);
    setSubmitting(true);
    setError('');
    try {
      const order = await placeOrder({
        customer: data.get('name'),
        email: user?.email || '',
        phone: String(data.get('phone') || '').trim(),
        address: `${data.get('address')}, ${data.get('city')}`,
        note: data.get('note'),
        payment: payment === 'COD' ? 'COD' : 'KHQR',
        couponCode,
      });
      navigate(`/order-complete/${order.orderNumber}`, { state: { order } });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };
  if (loading) return <TranslateTree><main className="empty-state checkout-empty"><p className="loading-note">កំពុងទាញព័ត៌មានពី Database...</p></main></TranslateTree>;
  if (!cart.length) return <TranslateTree><main className="empty-state checkout-empty"><span className="empty-state-cart-icon"><CartIcon /></span><h2>កន្ត្រកទំនិញនៅទទេ</h2><Link className="button-primary" to="/products">ស្វែងរកផលិតផល</Link></main></TranslateTree>;

  return <TranslateTree><main className="content-wrap checkout-page"><PageIntro title="ទូទាត់ និងបញ្ជាទិញ" description="បំពេញព័ត៌មានដឹកជញ្ជូន និងជ្រើសរើសវិធីទូទាត់ដែលអ្នកពេញចិត្ត។" />
    <form className="checkout-layout" onSubmit={submit}><div className="checkout-form">
      {error && <div className="form-error">{error}</div>}
      <section className="form-section"><div className="form-section-heading"><span>01</span><div><h2>ព័ត៌មានដឹកជញ្ជូន</h2><p>សូមបញ្ចូលព័ត៌មានរបស់អ្នកឱ្យបានត្រឹមត្រូវ</p></div></div>
        <div className="form-grid"><label>ឈ្មោះពេញ<input required name="name" defaultValue={user?.name || ''} placeholder="ឧ. សុខា សុវណ្ណ" /></label><label>លេខទូរស័ព្ទ<input required name="phone" type="tel" defaultValue={user?.phone || ''} placeholder="+855 69 601 345" /></label><label className="span-two">អាសយដ្ឋាន<input required name="address" placeholder="ផ្ទះលេខ, ផ្លូវ, សង្កាត់/ឃុំ" /></label><label>ខេត្ត/រាជធានី<input required name="city" placeholder="ភ្នំពេញ" /></label><label>កំណត់ចំណាំ (ស្រេចចិត្ត)<input name="note" placeholder="ព័ត៌មានបន្ថែមសម្រាប់អ្នកដឹកជញ្ជូន" /></label></div>
      </section>
      <section className="form-section"><div className="form-section-heading"><span>02</span><div><h2>វិធីទូទាត់</h2><p>ជ្រើសរើសវិធីទូទាត់ដែលងាយស្រួលសម្រាប់អ្នក</p></div></div>
        <div className="payment-options">{[['KHQR', '▦', 'Bakong KHQR', 'ស្កេន QR តាមកម្មវិធីធនាគារដែលគាំទ្រ KHQR'], ['COD', '៛', 'បង់ប្រាក់ពេលទទួល', 'ទូទាត់ជាសាច់ប្រាក់ជាមួយអ្នកដឹកជញ្ជូន']].map(([value, icon, title, desc]) => <label className={`payment-option ${payment === value ? 'selected' : ''}`} key={value}><input type="radio" name="payment" value={value} checked={payment === value} onChange={() => { setPayment(value); setError(''); }} /><span className="payment-icon">{icon}</span><span><b>{title}</b><small>{desc}</small></span><i>{payment === value ? '●' : '○'}</i></label>)}</div>
        {payment === 'KHQR' && <p className="secure-note">QR Bakong នឹងបង្ហាញនៅទំព័របន្ទាប់ ក្រោយចុច «បញ្ជាក់ការកុម្ម៉ង់»។ ការទូទាត់នឹងត្រូវបានផ្ទៀងផ្ទាត់ដោយស្វ័យប្រវត្តិ។</p>}
      </section>
      <button className="button-primary full-button place-order" type="submit" disabled={submitting}>{submitting ? 'កំពុងរក្សាទុក...' : 'បញ្ជាក់ការកុម្ម៉ង់'}</button>
    </div><aside className="order-summary checkout-summary"><h2>ការកុម្ម៉ង់របស់អ្នក</h2>{cart.map((item) => <div className="checkout-item" key={`${item._id}-${item.selectedColor}`}><img src={getProductImageUrl(item.image, 320)} alt={item.name} /><div><b>{item.name}</b><small>{item.selectedColor ? `ពណ៌ ${item.selectedColor} · ` : ''}ចំនួន ${item.quantity}</small></div><b>{money(item.price * item.quantity)}</b></div>)}<div className="summary-line"><span>សរុបរង</span><b>{money(cartTotal)}</b></div>{coupon && <div className="summary-line discount-line"><span>កូដ {coupon.code} ({coupon.discountAmount ? money(coupon.discountAmount) : `${coupon.discountPercent}%`})</span><b>−{money(discount)}</b></div>}<div className="summary-line"><span>ដឹកជញ្ជូន</span><b>{shipping ? money(shipping) : 'ឥតគិតថ្លៃ'}</b></div><div className="summary-total"><span>សរុបត្រូវបង់</span><b>{money(cartTotal - discount + shipping)}</b></div><p className="secure-note">បង់ប្រាក់មានសុវត្ថិភាព · ទំនិញមានការធានា</p></aside></form>
  </main></TranslateTree>;
}

export function OrderCompletePage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { refreshOrders } = useShop();
  const initialOrder = location.state?.order || null;
  const [order, setOrder] = useState(initialOrder);
  const [profileRedirectSeconds, setProfileRedirectSeconds] = useState(5 * 60);
  const [loadingOrder, setLoadingOrder] = useState(!initialOrder || (
    initialOrder.paymentProvider === 'BAKONG'
    && initialOrder.paymentStatus !== 'Paid'
    && initialOrder.status !== 'Cancelled'
    && !initialOrder.paymentQr
  ));
  const [error, setError] = useState('');
  const [creatingPdf, setCreatingPdf] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentConfirmationOpen, setPaymentConfirmationOpen] = useState(false);
  const paymentCheckInProgress = useRef(false);
  const paymentPollingStopped = useRef(false);
  const paymentConfirmationShown = useRef(false);
  const orderLoadRequest = useRef({ id: null, request: null });
  const orderPayment = order?.payment;
  const orderPaymentProvider = order?.paymentProvider;
  const orderPaymentStatus = order?.paymentStatus;
  const orderStatus = order?.status;
  const hasCustomerAccount = Boolean(order?.user);
  const needsOrderLoad = !order || (
    orderPaymentProvider === 'BAKONG'
    && orderPaymentStatus !== 'Paid'
    && orderStatus !== 'Cancelled'
    && !order.paymentQr
  );
  const shouldReturnToProfile = orderPayment === 'KHQR'
    && orderPaymentProvider === 'BAKONG'
    && orderPaymentStatus !== 'Paid'
    && orderStatus !== 'Cancelled'
    && hasCustomerAccount;
  useEffect(() => {
    paymentPollingStopped.current = false;
  }, [id]);
  const verifyBakongPayment = useCallback(async () => {
    if (paymentCheckInProgress.current) return null;
    paymentCheckInProgress.current = true;
    setVerifyingPayment(true);
    try {
      const updatedOrder = await checkBakongOrderPayment(id);
      setOrder(updatedOrder);
      setError('');
      if (updatedOrder.paymentStatus === 'Paid' && orderPaymentStatus !== 'Paid' && !paymentConfirmationShown.current) {
        paymentConfirmationShown.current = true;
        setPaymentConfirmationOpen(true);
      }
      if (updatedOrder.paymentStatus === 'Paid' || updatedOrder.status === 'Cancelled') {
        await refreshOrders();
      }
      return updatedOrder;
    } catch (requestError) {
      const invalidCredentials = /Bakong rejected the server API token \(HTTP (401|403)\)/.test(requestError.message);
      if ([401, 403].includes(requestError.status) || invalidCredentials) {
        paymentPollingStopped.current = true;
      }
      setError(requestError.message);
      return null;
    } finally {
      paymentCheckInProgress.current = false;
      setVerifyingPayment(false);
    }
  }, [id, orderPaymentStatus, refreshOrders]);
  const handlePaymentCheck = async () => {
    paymentPollingStopped.current = false;
    setError('');
    setCheckingPayment(true);
    try {
      await verifyBakongPayment();
    } finally {
      setCheckingPayment(false);
    }
  };
  useEffect(() => {
    if (!shouldReturnToProfile) return undefined;
    const redirectAt = Date.now() + 5 * 60 * 1000;
    const interval = window.setInterval(() => {
      const secondsRemaining = Math.max(0, Math.ceil((redirectAt - Date.now()) / 1000));
      setProfileRedirectSeconds(secondsRemaining);
      if (secondsRemaining === 0) {
        window.clearInterval(interval);
        navigate('/account#orders', { replace: true });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [navigate, shouldReturnToProfile]);
  useEffect(() => {
    if (!needsOrderLoad) return undefined;
    let active = true;
    if (orderLoadRequest.current.id !== id) {
      orderLoadRequest.current = { id, request: fetchOrder(id) };
    }
    orderLoadRequest.current.request
      .then((fetchedOrder) => {
        if (active) {
          setOrder(fetchedOrder);
          setError('');
          setLoadingOrder(false);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
          setLoadingOrder(false);
        }
      });
    return () => { active = false; };
  }, [id, needsOrderLoad]);
  useEffect(() => {
    if (
      orderPayment !== 'KHQR'
      || orderPaymentProvider !== 'BAKONG'
      || orderPaymentStatus === 'Paid'
      || orderStatus === 'Cancelled'
    ) return undefined;
    let active = true;
    let timeoutId;
    let completedChecks = 0;
    const verifyPayment = async () => {
      if (!active || paymentPollingStopped.current) return;
      await verifyBakongPayment();
      if (active && !paymentPollingStopped.current) {
        completedChecks += 1;
        timeoutId = window.setTimeout(verifyPayment, 5_000 * (completedChecks + 1));
      }
    };
    timeoutId = window.setTimeout(verifyPayment, 5_000);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [orderPayment, orderPaymentProvider, orderPaymentStatus, orderStatus, verifyBakongPayment]);
  const downloadReceiptPdf = async () => {
    const receipt = document.querySelector('.customer-print-receipt');
    if (!(receipt instanceof HTMLElement)) {
      setError('មិនអាចរកវិក្កយបត្រដើម្បីបង្កើត PDF បានទេ។');
      return;
    }
    setCreatingPdf(true);
    setError('');
    receipt.classList.add('pdf-exporting');
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      if (document.fonts?.ready) await document.fonts.ready;
      const canvas = await html2canvas(receipt, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
        logging: false,
      });
      if (!canvas.width || !canvas.height) throw new Error('វិក្កយបត្រទទេ មិនអាចបង្កើត PDF បានទេ។');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const margin = 12;
      const contentWidth = pdf.internal.pageSize.getWidth() - margin * 2;
      const contentHeight = pdf.internal.pageSize.getHeight() - margin * 2;
      const pageHeightPixels = Math.floor(canvas.width * contentHeight / contentWidth);
      let offset = 0;
      while (offset < canvas.height) {
        const sliceHeight = Math.min(pageHeightPixels, canvas.height - offset);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;
        const context = pageCanvas.getContext('2d');
        if (!context) throw new Error('កម្មវិធីមិនអាចបង្កើតរូបភាព PDF បានទេ។');
        context.drawImage(canvas, 0, offset, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        if (offset > 0) pdf.addPage();
        const sliceHeightMm = sliceHeight * contentWidth / canvas.width;
        pdf.addImage(pageCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', margin, margin, contentWidth, sliceHeightMm, undefined, 'FAST');
        offset += sliceHeight;
      }
      pdf.save(`${order.orderNumber}-receipt.pdf`);
    } catch (requestError) {
      console.error('Unable to generate customer receipt PDF:', requestError);
      setError('មិនអាចទាញយក PDF បានទេ។ សូមសាកល្បងម្ដងទៀត។');
    } finally {
      receipt.classList.remove('pdf-exporting');
      setCreatingPdf(false);
    }
  };
  return <TranslateTree><main className="empty-state order-complete order-complete-page">
    <section className="order-success-hero">
      <span className="complete-check" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.2 3 3L16.8 9" /></svg></span>
      <h1>សូមអរគុណសម្រាប់ការកុម្ម៉ង់!</h1>
      <p>{order?.paymentStatus !== 'Paid' ? 'សូមពិនិត្យទំនិញមុននឹងធ្វើការបង់ប្រាក់' : 'យើងបានទទួលការកុម្ម៉ង់របស់អ្នក ហើយកំពុងរៀបចំទំនិញ។'}</p>
      {order && <div className="order-success-number"><span>លេខកុម្ម៉ង់</span><b>{order.orderNumber}</b></div>}
    </section>
    {paymentConfirmationOpen && order?.paymentStatus === 'Paid' && <div className="receipt-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setPaymentConfirmationOpen(false); }}>
      <section className="receipt-modal payment-confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="payment-confirmation-title">
        <header><div><h2 id="payment-confirmation-title">បានបញ្ជាក់ការទូទាត់ជោគជ័យ</h2><p>Bakong បានបញ្ជាក់ថាអ្នកបានបង់ប្រាក់រួចរាល់។</p></div><button type="button" onClick={() => setPaymentConfirmationOpen(false)} aria-label="បិទការបញ្ជាក់">×</button></header>
        <div className="payment-confirmation-details">
          <div><span>លេខកុម្ម៉ង់</span><b>{order.orderNumber}</b></div>
          <div><span>ចំនួនទឹកប្រាក់</span><b>{money(order.total)}</b></div>
          <button className="button-primary" type="button" onClick={() => {
            setPaymentConfirmationOpen(false);
            document.getElementById('customer-payment-receipt')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}>មើលវិក្កយបត្រ</button>
        </div>
      </section>
    </div>}
    {order?.paymentProvider === 'BAKONG' && order.paymentStatus !== 'Paid' && order.status !== 'Cancelled' && order.paymentQr && <section className="bakong-payment-card" aria-live="polite">
      <h2>Bakong KHQR · {order.orderNumber}</h2>
      <div className="bakong-qr"><QRCodeSVG value={order.paymentQr} size={240} level="M" includeMargin /></div>
      <strong>{money(order.total)}</strong>
      <p>សូមពិនិត្យចំនួនប្រាក់ និងឈ្មោះទទួលប្រាក់ មុនបញ្ជាក់ការទូទាត់ក្នុងកម្មវិធីធនាគារ។</p>
      {shouldReturnToProfile && <small aria-live="polite">ត្រឡប់ទៅ Profile ក្នុង៖ <strong>{`${Math.floor(profileRedirectSeconds / 60)}:${String(profileRedirectSeconds % 60).padStart(2, '0')}`}</strong></small>}
      <button className="button-primary" type="button" onClick={handlePaymentCheck} disabled={checkingPayment || verifyingPayment}>
        {checkingPayment || verifyingPayment ? 'កំពុងផ្ទៀងផ្ទាត់ការទូទាត់...' : 'ខ្ញុំបានបង់ប្រាក់រួច · ពិនិត្យឥឡូវ'}
      </button>
    </section>}
    {loadingOrder && <p role="status">កំពុងទាញយកការកុម្ម៉ង់ និង QR Bakong...</p>}
    {order?.paymentProvider === 'BAKONG' && order.paymentStatus !== 'Paid' && order.status !== 'Cancelled' && !order.paymentQr && !loadingOrder && !error && <p className="form-error" role="alert">មិនអាចទាញ QR Bakong សម្រាប់ការកុម្ម៉ង់នេះបានទេ។ សូម refresh ទំព័រ ឬទាក់ទង Admin។</p>}
    {order?.paymentProvider === 'BAKONG' && order.paymentStatus === 'Paid' && <p className="bakong-payment-success">បានផ្ទៀងផ្ទាត់ការទូទាត់ជាមួយ Bakong រួចរាល់។</p>}
    {order?.status === 'Cancelled' && <p className="form-error">ការកុម្ម៉ង់នេះត្រូវបានបោះបង់ ព្រោះ QR បានផុតកំណត់ ឬអ្នកបានបោះបង់ការកុម្ម៉ង់។</p>}
    {order && order.paymentStatus !== 'Paid' && order.status !== 'Cancelled' && <article className="order-purchase-summary" aria-label="ពិនិត្យទំនិញមុនបង់ប្រាក់">
      <header><div><h2>ទំនិញក្នុងការកុម្ម៉ង់</h2></div><b>{order.items?.length || 0} ប្រភេទ</b></header>
      <div className="order-purchase-items">
        {order.items?.map((item, index) => <div className="order-purchase-item" key={`${item.product || item.name}-${index}`}>
          {item.image && <img src={item.image} alt={item.name} />}
          <div><b>{item.name}</b>{[item.storage, item.color].filter(Boolean).length > 0 && <small>{[item.storage, item.color].filter(Boolean).join(' · ')}</small>}<span>ចំនួន {item.quantity}</span></div>
          <strong>{money(item.price * item.quantity)}</strong>
        </div>)}
      </div>
      <div className="order-purchase-totals">
        <div><span>សរុបរង</span><b>{money(order.subtotal)}</b></div>
        {order.discount > 0 && <div><span>បញ្ចុះតម្លៃ{order.discountCode ? ` (${order.discountCode})` : ''}</span><b>−{money(order.discount)}</b></div>}
        <div><span>ដឹកជញ្ជូន</span><b>{order.shipping ? money(order.shipping) : 'ឥតគិតថ្លៃ'}</b></div>
        <div className="order-purchase-grand-total"><span>សរុបត្រូវបង់</span><strong>{money(order.total)}</strong></div>
      </div>
    </article>}
    {order && order.paymentStatus === 'Paid' && <article id="customer-payment-receipt" className="customer-print-receipt"><header className="customer-receipt-header"><div><strong>PHONE KH</strong><span>បង្កាន់ដៃការកុម្ម៉ង់</span></div><div><h2>វិក្កយបត្រ</h2><b>{order.orderNumber}</b></div></header><div className="customer-receipt-meta"><div><span>អតិថិជន</span><b>{order.customer}</b></div><div><span>ទូរស័ព្ទ</span><b>{order.phone}</b></div><div><span>កាលបរិច្ឆេទ</span><b>{order.createdAt ? new Date(order.createdAt).toLocaleString() : '—'}</b></div><div><span>វិធីទូទាត់</span><b>{order.payment === 'COD' ? 'បង់ប្រាក់ពេលទទួល' : `${order.paymentProvider || 'KHQR'} · KHQR`} · បានបង់ប្រាក់</b></div><div className="customer-receipt-address"><span>អាសយដ្ឋានដឹកជញ្ជូន</span><b>{order.address}</b></div></div><div className="customer-receipt-items"><div className="customer-receipt-item-head"><span>ផលិតផល</span><span>សរុប</span></div>{order.items?.map((item, index) => <div className="customer-receipt-item" key={`${item.product || item.name}-${index}`}><span>{item.name}{[item.storage, item.color].filter(Boolean).length ? ` · ${[item.storage, item.color].filter(Boolean).join(' · ')}` : ''} × ${item.quantity}</span><b>{money(item.price * item.quantity)}</b></div>)}</div><div className="customer-receipt-totals"><div><span>សរុបរង</span><b>{money(order.subtotal)}</b></div>{order.discount > 0 && <div><span>បញ្ចុះតម្លៃ{order.discountCode ? ` (${order.discountCode})` : ''}</span><b>−{money(order.discount)}</b></div>}<div><span>ដឹកជញ្ជូន</span><b>{order.shipping ? money(order.shipping) : 'ឥតគិតថ្លៃ'}</b></div><div className="customer-receipt-grand-total"><span>សរុបត្រូវបង់</span><b>{money(order.total)}</b></div></div><footer>សូមអរគុណដែលបានគាំទ្រ PHONE KH</footer></article>}
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="order-complete-actions">
      {order && order.paymentStatus === 'Paid' && <><button className="button-secondary customer-print-button" type="button" onClick={downloadReceiptPdf} disabled={creatingPdf}><span aria-hidden="true">↓</span>{creatingPdf ? 'កំពុងបង្កើត PDF...' : 'ទាញយកវិក្កយបត្រ PDF'}</button><small className="customer-pdf-help">PDF នឹងទាញយកទៅក្នុងឧបករណ៍របស់អ្នកដោយផ្ទាល់។</small></>}
      <Link className="button-primary" to={order?.user ? '/account' : '/products'}>{order?.user ? 'មើលស្ថានភាពការកុម្ម៉ង់' : 'បន្តទិញទំនិញ'}</Link>
    </div>
  </main></TranslateTree>;
}

export function LoginPage({ register = false }) {
  const { signIn, signUp } = useShop();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedNext = params.get('next');
  const nextPath = requestedNext?.startsWith('/')
    && !requestedNext.startsWith('//')
    && !requestedNext.includes('\\')
    ? requestedNext
    : '/account';
  const [error, setError] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpStage, setOtpStage] = useState(0);
  const [verificationToken, setVerificationToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const sendOtp = async () => {
    setSubmitting(true);
    setError('');
    setOtpMessage('');
    setOtp('');
    try {
      const result = await requestEmailOtp(registrationEmail);
      setOtpStage(1);
      setOtpMessage(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSubmitting(true);
    setError('');
    try {
      const credentials = {
        email: register ? registrationEmail : data.get('email'),
        password: data.get('password'),
      };
      if (register) {
        if (otpStage === 0) {
          const result = await requestEmailOtp(registrationEmail);
          setOtpStage(1);
          setOtpMessage(result.message);
          return;
        }
        if (otpStage === 1) {
          const result = await verifyEmailOtp(registrationEmail, data.get('otp'));
          setVerificationToken(result.verificationToken);
          setOtpStage(2);
          setOtpMessage('អ៊ីមែលរបស់អ្នកត្រូវបានផ្ទៀងផ្ទាត់រួចរាល់។');
          return;
        }
        await signUp({
          ...credentials,
          name: data.get('name'),
          phone: data.get('phone') || '',
          verificationToken,
        });
      } else {
        await signIn(credentials);
      }
      navigate(nextPath, { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };
  const authSwitchPath = `${register ? '/login' : '/register'}?next=${encodeURIComponent(nextPath)}`;
  return <TranslateTree><main className="auth-page">
    <div className="auth-art"><span className="eyebrow">PHONE KH MEMBERS</span><h2>ពិភពបច្ចេកវិទ្យា<br />ចាប់ផ្ដើមពីទីនេះ</h2><p>ចូលរួមជាមួយ PHONE KH និងទទួលបានបទពិសោធន៍ទិញទំនិញកាន់តែងាយស្រួល។</p><div className="auth-art-mark">P<span>K</span></div></div>
    <form className="auth-form" onSubmit={submit}>
      <h1>{register ? 'ចូលរួមជាមួយយើង' : 'ចូលគណនីរបស់អ្នក'}</h1>
      <p>{nextPath === '/cart' || nextPath.startsWith('/checkout') ? 'សូមចូលគណនី ឬបង្កើតគណនី ដើម្បីបន្តការទិញទំនិញរបស់អ្នក។' : 'បញ្ចូលព័ត៌មានរបស់អ្នកដើម្បីបន្ត'}</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      {otpMessage && <div className="success-box" role="status">{otpMessage}</div>}
      {register && <label>ឈ្មោះពេញ<input required={otpStage === 2} name="name" placeholder="ឈ្មោះរបស់អ្នក" /></label>}
      <label>អ៊ីមែល<input
        required
        name="email"
        type="email"
        placeholder={register ? 'you@gmail.com' : 'you@example.com'}
        value={register ? registrationEmail : undefined}
        onChange={register ? (event) => {
          const nextEmail = event.target.value;
          if (nextEmail.trim().toLowerCase() !== registrationEmail.trim().toLowerCase()) {
            setOtpStage(0);
            setVerificationToken('');
            setOtpMessage('');
            setOtp('');
          }
          setRegistrationEmail(nextEmail);
        } : undefined}
      /></label>
      {register && <label>លេខទូរស័ព្ទ<input name="phone" type="tel" placeholder="+855 123456789" /></label>}
      {register && otpStage === 1 && <label>លេខកូដ OTP<input
        required
        name="otp"
        type="text"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength="6"
        value={otp}
        onChange={(event) => setOtp(event.target.value)}
        placeholder="បញ្ចូលលេខកូដ 6 ខ្ទង់"
      /></label>}
      <PasswordField
        label="ពាក្យសម្ងាត់"
        required={!register || otpStage === 2}
        name="password"
        autoComplete={register ? 'new-password' : 'current-password'}
        minLength={!register || otpStage === 2 ? 6 : undefined}
        maxLength={register ? 128 : undefined}
        placeholder="យ៉ាងតិច 6 តួអក្សរ"
      />
      {register && otpStage === 1 && <button className="auth-email-change" type="button" onClick={sendOtp} disabled={submitting}>មិនទទួលបានកូដ? ផ្ញើម្ដងទៀត</button>}
      {!register && <div className="auth-switch"><Link to="/forgot-password">ភ្លេចពាក្យសម្ងាត់?</Link></div>}
      <button className="button-primary full-button" type="submit" disabled={submitting}>
        {submitting ? 'កំពុងដំណើរការ...' : register ? otpStage === 0 ? 'ផ្ញើ OTP ទៅ Gmail' : otpStage === 1 ? 'ផ្ទៀងផ្ទាត់ OTP' : 'បង្កើតគណនី' : 'ចូលគណនី'}
      </button>
      <div className="auth-switch">{register ? 'មានគណនីរួចហើយ?' : 'មិនទាន់មានគណនី?'} <Link to={authSwitchPath}>{register ? 'ចូលគណនី' : 'ចុះឈ្មោះឥឡូវនេះ'}</Link></div>
    </form>
  </main></TranslateTree>;
}

function PasswordField({ label, ...inputProps }) {
  const { language } = useLanguage();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible
    ? language === 'km' ? 'លាក់ពាក្យសម្ងាត់' : 'Hide password'
    : language === 'km' ? 'បង្ហាញពាក្យសម្ងាត់' : 'Show password';

  return <label>{label}<span className="password-input-wrap">
    <input {...inputProps} type={visible ? 'text' : 'password'} />
    <button
      className="password-visibility-toggle"
      type="button"
      aria-label={toggleLabel}
      aria-pressed={visible}
      title={toggleLabel}
      onClick={() => setVisible((current) => !current)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        {!visible && <path d="m3 3 18 18" />}
      </svg>
    </button>
  </span></label>;
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [stage, setStage] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resendOtp = async () => {
    setSubmitting(true);
    setError('');
    try {
      const result = await requestPasswordResetOtp(email);
      setMessage(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSubmitting(true);
    setError('');
    try {
      if (stage === 0) {
        const result = await requestPasswordResetOtp(email);
        setMessage(result.message);
        setStage(1);
      } else if (stage === 1) {
        const result = await verifyPasswordResetOtp(email, data.get('otp'));
        setResetToken(result.resetToken);
        setMessage('បានផ្ទៀងផ្ទាត់ Gmail រួចរាល់។ សូមដាក់ពាក្យសម្ងាត់ថ្មី។');
        setStage(2);
      } else if (stage === 2) {
        const result = await resetPassword(email, resetToken, data.get('newPassword'));
        setMessage(result.message);
        setStage(3);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return <TranslateTree><main className="auth-page">
    <div className="auth-art"><span className="eyebrow">PHONE KH ACCOUNT</span><h2>ស្តារគណនីរបស់អ្នកឡើងវិញ</h2><p>ផ្ទៀងផ្ទាត់ Gmail របស់អ្នក ដើម្បីកំណត់ពាក្យសម្ងាត់ថ្មី។</p><div className="auth-art-mark">P<span>K</span></div></div>
    <form className="auth-form" onSubmit={submit}>
      <h1>ភ្លេចពាក្យសម្ងាត់?</h1>
      <p>យើងនឹងផ្ញើ OTP ទៅ Gmail ដែលបានភ្ជាប់ជាមួយគណនី PHONE KH របស់អ្នក។</p>
      {error && <div className="form-error" role="alert">{error}</div>}
      {message && <div className="success-box" role="status">{message}</div>}
      {stage < 3 && <>
        <label>អ៊ីមែល Gmail<input
          required
          name="email"
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setOtp('');
            setResetToken('');
            setStage(0);
            setMessage('');
          }}
          placeholder="you@gmail.com"
        /></label>
        {stage === 1 && <label>លេខកូដ OTP<input
          required
          name="otp"
          type="text"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength="6"
          value={otp}
          onChange={(event) => setOtp(event.target.value)}
          placeholder="បញ្ចូលលេខកូដ 6 ខ្ទង់"
        /></label>}
        {stage === 1 && <button className="auth-email-change" type="button" onClick={resendOtp} disabled={submitting}>មិនទទួលបានកូដ? ផ្ញើម្ដងទៀត</button>}
        {stage === 2 && <PasswordField
          label="ពាក្យសម្ងាត់ថ្មី"
          required
          name="newPassword"
          autoComplete="new-password"
          minLength="6"
          maxLength="128"
          placeholder="យ៉ាងតិច 6 តួអក្សរ"
        />}
        <button className="button-primary full-button" type="submit" disabled={submitting}>
          {submitting ? 'កំពុងដំណើរការ...' : stage === 0 ? 'ផ្ញើ OTP' : stage === 1 ? 'ផ្ទៀងផ្ទាត់ OTP' : 'កំណត់ពាក្យសម្ងាត់ថ្មី'}
        </button>
      </>}
      <div className="auth-switch"><Link to="/login">ត្រឡប់ទៅចូលគណនី</Link></div>
    </form>
  </main></TranslateTree>;
}

export function AccountPage() {
  const { user, signOut, orders, loading, saveUserProfile, cancelOrder, confirmRefundReceived, confirmOrderReceived } = useShop();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [profileImageDraft, setProfileImageDraft] = useState(null);
  const profileImage = profileImageDraft && profileImageDraft.userId === user?.id
    ? profileImageDraft.value
    : user?.profileImage || '';
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [cancellationOrder, setCancellationOrder] = useState(null);
  const [refundQrDraft, setRefundQrDraft] = useState('');
  const [cancellationError, setCancellationError] = useState('');
  const [cancellationNotice, setCancellationNotice] = useState('');
  const [cancellationSaving, setCancellationSaving] = useState(false);
  const cancellationNeedsRefund = cancellationOrder?.payment === 'KHQR' && cancellationOrder.paymentStatus === 'Paid';
  const [refundConfirmationOrder, setRefundConfirmationOrder] = useState('');
  const [receiptConfirmationOrder, setReceiptConfirmationOrder] = useState('');
  const [contactMessages, setContactMessages] = useState([]);
  const [contactMessagesError, setContactMessagesError] = useState('');
  const [contactReplyDrafts, setContactReplyDrafts] = useState({});
  const [replyingToContactMessage, setReplyingToContactMessage] = useState('');
  const profileImageInput = useRef(null);
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const loadContactMessages = async () => {
      try {
        const messages = await fetchMyContactMessages();
        if (active) {
          setContactMessages(messages);
          setContactMessagesError('');
        }
      } catch (requestError) {
        if (active) setContactMessagesError(requestError.message);
      }
    };
    loadContactMessages();
    const interval = window.setInterval(loadContactMessages, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user]);
  const sendContactReply = async (event, messageId) => {
    event.preventDefault();
    const body = String(contactReplyDrafts[messageId] || '').trim();
    if (!body) return;
    setReplyingToContactMessage(messageId);
    setContactMessagesError('');
    try {
      const updated = await replyToMyContactMessage(messageId, body);
      setContactMessages((current) => current.map((message) => message._id === updated._id ? updated : message));
      setContactReplyDrafts((current) => ({ ...current, [messageId]: '' }));
    } catch (requestError) {
      setContactMessagesError(requestError.message);
    } finally {
      setReplyingToContactMessage('');
    }
  };
  if (loading) return <TranslateTree><main className="empty-state"><p className="loading-note">កំពុងទាញព័ត៌មានគណនីពី Database...</p></main></TranslateTree>;
  if (!user) return <TranslateTree><main className="empty-state"><span className="account-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></span><h2>សូមចូលគណនីរបស់អ្នក</h2><p>ចូលគណនីដើម្បីមើលព័ត៌មាន និងប្រវត្តិការកុម្ម៉ង់។</p><Link className="button-primary" to="/login">ចូលគណនី</Link></main></TranslateTree>;
  const handleProfileImageChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setProfileError('');
    setProfileNotice('');
    try {
      setProfileImageDraft({ userId: user.id, value: await prepareProfileImage(file) });
    } catch (requestError) {
      setProfileError(requestError.message || 'មិនអាចដំណើរការរូបភាពបានទេ។');
      event.target.value = '';
    }
  };
  const saveProfileImage = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileNotice('');
    try {
      await saveUserProfile({ profileImage });
      setProfileImageDraft(null);
      setProfileNotice('រូបភាពប្រវត្តិរូបត្រូវបានរក្សាទុក។');
    } catch (requestError) {
      setProfileError(requestError.message);
    } finally {
      setProfileSaving(false);
    }
  };
  const handleRefundQrChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      setCancellationError('សូមជ្រើសរើសរូបភាព QR ប្រភេទ JPEG, PNG ឬ WebP ដែលមានទំហំមិនលើស 4 MB។');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setCancellationError('មិនអាចអានរូបភាព QR បានទេ។');
        return;
      }
      setRefundQrDraft(reader.result);
      setCancellationError('');
    };
    reader.onerror = () => setCancellationError('មិនអាចអានរូបភាព QR បានទេ។');
    reader.readAsDataURL(file);
  };
  const submitOrderCancellation = async (event) => {
    event.preventDefault();
    if (!cancellationOrder) return;
    if (cancellationNeedsRefund && !refundQrDraft) {
      setCancellationError('សូមដាក់រូបភាព QR គណនីដែលត្រូវទទួលប្រាក់ត្រឡប់។');
      return;
    }
    setCancellationSaving(true);
    setCancellationError('');
    try {
      await cancelOrder(cancellationOrder.orderNumber, refundQrDraft);
      setCancellationNotice(`ការកុម្ម៉ង់ ${cancellationOrder.orderNumber} ត្រូវបានបោះបង់${cancellationNeedsRefund ? '។ សំណើសងប្រាក់ត្រូវបានផ្ញើទៅ Admin' : ''}។`);
      setCancellationOrder(null);
      setRefundQrDraft('');
    } catch (requestError) {
      setCancellationError(requestError.message);
    } finally {
      setCancellationSaving(false);
    }
  };
  const closeCancellation = () => {
    if (cancellationSaving) return;
    setCancellationOrder(null);
    setRefundQrDraft('');
    setCancellationError('');
  };
  const acknowledgeRefund = async (orderNumber) => {
    setRefundConfirmationOrder(orderNumber);
    setCancellationError('');
    try {
      await confirmRefundReceived(orderNumber);
      setCancellationNotice(`បានបញ្ជាក់ថាអ្នកបានទទួលប្រាក់សងវិញសម្រាប់ការកុម្ម៉ង់ ${orderNumber}។`);
    } catch (requestError) {
      setCancellationError(requestError.message);
    } finally {
      setRefundConfirmationOrder('');
    }
  };
  const acknowledgeOrderReceived = async (orderNumber) => {
    setReceiptConfirmationOrder(orderNumber);
    setCancellationError('');
    try {
      await confirmOrderReceived(orderNumber);
      setCancellationNotice(`បានបញ្ជាក់ថាអ្នកបានទទួលទំនិញពីការកុម្ម៉ង់ ${orderNumber}។`);
    } catch (requestError) {
      setCancellationError(requestError.message);
    } finally {
      setReceiptConfirmationOrder('');
    }
  };
  return (
    <TranslateTree><main className="content-wrap account-page">
      <PageIntro title={`សួស្តី ${user.name}`} description="គ្រប់គ្រងព័ត៌មានគណនី និងតាមដានការកុម្ម៉ង់របស់អ្នក។" />
      <div className="account-layout">
        <aside className="account-card">
          <form className="profile-image-form" onSubmit={saveProfileImage}>
            <button className="profile-avatar-picker" type="button" onClick={() => profileImageInput.current?.click()} aria-label={profileImage ? 'ប្តូររូបភាពប្រវត្តិរូប' : 'ជ្រើសរើសរូបភាពប្រវត្តិរូប'} title="ចុចដើម្បីជ្រើសរើសរូបភាព">
              {profileImage ? <img src={profileImage} alt="" /> : <span>{String(user.name).charAt(0).toUpperCase()}</span>}
              <span className="profile-avatar-overlay"><span aria-hidden="true">📷</span>{!profileImage && <small>ដាក់រូប</small>}</span>
            </button>
            <input ref={profileImageInput} className="profile-image-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfileImageChange} tabIndex="-1" aria-label="ជ្រើសរើសរូបភាពប្រវត្តិរូប" />
            <small className="profile-image-hint">ចុចលើរូបក្នុងរង្វង់ដើម្បីជ្រើសរើសរូបថ្មី</small>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            {user.welcomeCouponCode && <div className="welcome-coupon-card"><small>លេខកូដស្វាគមន៍</small><strong>{user.welcomeCouponCode}</strong><p>បញ្ចុះ $50 លើសរុបផលិតផលចាប់ពី $500 និងប្រើបាន ២ ដង។</p></div>}
            {profileError && <p className="form-error" role="alert">{profileError}</p>}
            {profileNotice && <p className="success-box" role="status">{profileNotice}</p>}
            <button className="button-primary full-button" type="submit" disabled={profileSaving}>{profileSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុករូបភាព'}</button>
            {profileImage && <button className="profile-image-remove" type="button" disabled={profileSaving} onClick={() => { setProfileImageDraft({ userId: user.id, value: '' }); setProfileNotice(''); }}>ដករូបភាពចេញ</button>}
          </form>
          <div className="account-menu">
            <span className="active"><svg className="account-menu-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>ទិដ្ឋភាពគណនី</span>
            {user.role === 'admin' && <Link className="account-admin-link" to="/admin"><svg className="account-menu-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="5" rx="1" /><rect x="13" y="10" width="8" height="11" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></svg>ផ្ទាំងគ្រប់គ្រង Admin<span aria-hidden="true"></span></Link>}
            <button onClick={async () => {
              const confirmation = language === 'en'
                ? 'Are you sure you want to sign out of your account?'
                : 'តើអ្នកប្រាកដថាចង់ចាកចេញពីគណនីមែនទេ?';
              if (!window.confirm(confirmation)) return;
              await signOut();
              navigate('/');
            }}>ចាកចេញ</button>
          </div>
        </aside>
        <section className="account-orders" id="orders">
          <div className="section-heading"><div><h2>ការកុម្ម៉ង់របស់ខ្ញុំ</h2><p>តាមដាន និងមើលប្រវត្តិការទិញរបស់អ្នក</p></div><Link className="text-link" to="/products">ទិញទំនិញ</Link></div>
          {cancellationNotice && <p className="success-box" role="status">{cancellationNotice}</p>}
          {cancellationError && !cancellationOrder && <p className="form-error" role="alert">{cancellationError}</p>}
          {orders.length ? orders.map((order) => <div className="account-order" key={order._id}><div><small>លេខកុម្ម៉ង់</small><b>{order.orderNumber}</b></div><div><small>កាលបរិច្ឆេទ</small><b>{new Date(order.createdAt).toLocaleDateString()}</b></div><div><small>សរុប</small><b>{money(order.total)}</b></div><span className="status-pill">{order.status === 'Pending' ? 'រង់ចាំ' : order.status === 'Processing' ? 'កំពុងរៀបចំ' : order.status === 'Completed' ? 'ដល់ទីតាំង · រង់ចាំទទួល' : order.status === 'Received' ? 'បានទទួលទំនិញ' : 'បានបោះបង់'}</span><span className={`refund-status ${order.paymentStatus === 'Paid' ? 'complete' : ''}`}>{order.paymentStatus === 'Paid' ? 'បានបង់ប្រាក់' : 'មិនទាន់បង់ប្រាក់'}</span>{order.paymentProvider === 'BAKONG' && order.paymentStatus !== 'Paid' && order.status === 'Pending' && <Link className="table-action account-cancel-button" to={`/order-complete/${order.orderNumber}`} state={{ order }}>បន្តទូទាត់ Bakong</Link>}{order.status === 'Completed' && <button className="button-primary refund-received-button" type="button" disabled={receiptConfirmationOrder === order.orderNumber} onClick={() => acknowledgeOrderReceived(order.orderNumber)}>{receiptConfirmationOrder === order.orderNumber ? 'កំពុងបញ្ជាក់...' : 'បញ្ជាក់ថាបានទទួលទំនិញ'}</button>}{order.refundStatus === 'Requested' && <span className="refund-status">កំពុងរង់ចាំ Admin បាញ់ប្រាក់</span>}{['Sent', 'Completed'].includes(order.refundStatus) && <><span className="refund-status">Admin បានបាញ់ប្រាក់ · រង់ចាំ User បញ្ជាក់</span><button className="button-primary refund-received-button" type="button" disabled={refundConfirmationOrder === order.orderNumber} onClick={() => acknowledgeRefund(order.orderNumber)}>{refundConfirmationOrder === order.orderNumber ? 'កំពុងបញ្ជាក់...' : 'បញ្ជាក់ថាបានទទួលប្រាក់'}</button></>}{order.refundStatus === 'Received' && <span className="refund-status complete">បានទទួលប្រាក់សងវិញ</span>}{['Pending', 'Processing'].includes(order.status) && <button className="table-action account-cancel-button" type="button" onClick={() => { setCancellationOrder(order); setCancellationError(''); setCancellationNotice(''); }}>បោះបង់ការកុម្ម៉ង់</button>}</div>) : null}
          {!orders.length && <p className="account-orders-empty">មិនទាន់មានការកុម្ម៉ង់ទេ។</p>}
          <div className="account-message-threads">
            <div className="section-heading"><div><h2>សាររបស់ខ្ញុំ</h2><p>សំណើដែលអ្នកបានផ្ញើ និងចម្លើយពី PHONE KH</p></div><Link className="text-link" to="/contact">ផ្ញើសារថ្មី</Link></div>
            {contactMessagesError && <p className="form-error" role="alert">{contactMessagesError}</p>}
            {contactMessages.length ? contactMessages.map((message) => <article className="account-message-thread" key={message._id}><div className="account-message-thread-heading"><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>{message.status === 'Replied' && <span>បានឆ្លើយតបពី Admin</span>}</div><div className="account-message-bubble customer"><b>សាររបស់អ្នក</b><p>{message.message}</p></div>{message.replies?.map((reply, index) => <div className={`account-message-bubble ${reply.authorRole === 'admin' ? 'admin' : 'customer'}`} key={`${message._id}-${reply.createdAt || index}`}><b>{reply.authorRole === 'admin' ? 'ចម្លើយពី PHONE KH' : 'សាររបស់អ្នក'}</b><time dateTime={reply.createdAt}>{new Date(reply.createdAt).toLocaleString()}</time><p>{reply.body}</p></div>)}<form className="account-message-reply" onSubmit={(event) => sendContactReply(event, message._id)}><textarea value={contactReplyDrafts[message._id] || ''} maxLength="5000" rows="2" required placeholder="សរសេរសារឆ្លើយតប..." onChange={(event) => setContactReplyDrafts((current) => ({ ...current, [message._id]: event.target.value }))} /><button className="button-primary" type="submit" disabled={replyingToContactMessage === message._id || !contactReplyDrafts[message._id]?.trim()}>{replyingToContactMessage === message._id ? 'កំពុងផ្ញើ...' : 'ផ្ញើចម្លើយ'}</button></form></article>) : !contactMessagesError && <p className="account-orders-empty">មិនទាន់មានសារទេ។</p>}
          </div>
        </section>
      </div>
      {cancellationOrder && <div className="receipt-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) closeCancellation(); }}><form className="receipt-modal cancellation-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-order-title" onSubmit={submitOrderCancellation}><header><div><h2 id="cancel-order-title">បោះបង់ការកុម្ម៉ង់ · {cancellationOrder.orderNumber}</h2><p>{cancellationNeedsRefund ? 'សូមបញ្ចូល QR គណនី ABA/ACLEDA របស់អ្នក ដើម្បីឲ្យ Admin ផ្ទេរប្រាក់ត្រឡប់។' : 'តើអ្នកប្រាកដថាចង់បោះបង់ការកុម្ម៉ង់នេះទេ?'}</p></div><button type="button" onClick={closeCancellation} aria-label="បិទផ្ទាំង" disabled={cancellationSaving}>×</button></header>{cancellationNeedsRefund && <><label className="refund-qr-upload">រូបភាព QR សម្រាប់ទទួលប្រាក់ត្រឡប់<input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleRefundQrChange} required={!refundQrDraft} /></label>{refundQrDraft && <img className="refund-qr-preview" src={refundQrDraft} alt="QR សម្រាប់ទទួលប្រាក់ត្រឡប់" />}</>}{cancellationError && <p className="form-error" role="alert">{cancellationError}</p>}<footer><button className="table-action" type="button" onClick={closeCancellation} disabled={cancellationSaving}>ត្រឡប់</button><button className="button-primary cancel-submit-button" type="submit" disabled={cancellationSaving}>{cancellationSaving ? 'កំពុងដំណើរការ...' : 'បញ្ជាក់ការបោះបង់'}</button></footer></form></div>}
    </main></TranslateTree>
  );
}

export function ContactPage() {
  const { user } = useShop();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const sendMessage = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setSubmitting(true);
    setError('');
    setSent(false);
    const form = new FormData(formElement);
    try {
      await submitContactMessage({ message: String(form.get('message') || '').trim() });
      formElement.reset();
      setSent(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };
  const contactUrl = new URL('/contact', window.location.origin).toString();
  return (
    <TranslateTree>
      <main className="content-wrap contact-page">
        <PageIntro title="ទាក់ទងមកយើង" description="មានសំណួរ ឬត្រូវការជំនួយ? ផ្ញើសារមកកាន់ក្រុមការងាររបស់យើង។" />
        <div className="contact-layout">
          <div className="contact-info">
            <h2>យើងរីករាយក្នុងការជួយអ្នក</h2>
            <p>ទាក់ទងមកក្រុមការងារ PHONE KH តាមរយៈវិធីណាមួយខាងក្រោម។</p>
            <div><b>⌖ &nbsp; អាសយដ្ឋាន</b><span>រាជធានីភ្នំពេញ, កម្ពុជា</span></div>
            <div><b>☎ &nbsp; ទូរស័ព្ទ</b><span>+855 69601345</span></div>
            <div><b>✉ &nbsp; អ៊ីមែល</b><span>barangloso@gmail.com</span></div>
            <div><b>◷ &nbsp; ម៉ោងធ្វើការក្នុងហាង</b><span>រៀងរាល់ថ្ងៃ 8:00 ព្រឹក - 8:00 យប់</span></div>
            <div><b>◷ &nbsp; ម៉ោងធ្វើការក្នុង APP</b><span>24ម៉ោង ក្នុងមួយអាទិត្យ</span></div>
          </div>
          {user ? (
            <form className="contact-form" onSubmit={sendMessage}>
              <h2>ផ្ញើសារមកយើង</h2>
              <p className="contact-reply-hint">យើងនឹងឆ្លើយតបនៅក្នុងទំព័រ <Link to="/account">គណនីរបស់អ្នក</Link>។</p>
              {sent && <div className="success-box" role="status">សាររបស់អ្នកត្រូវបានផ្ញើទៅកាន់ Admin ដោយជោគជ័យ។ យើងនឹងទាក់ទងទៅអ្នកវិញឆាប់ៗនេះ។</div>}
              {error && <div className="form-error" role="alert">{error}</div>}
              <label>ឈ្មោះ<input value={user.name} readOnly /></label>
              <label>អ៊ីមែល<input value={user.email} readOnly /></label>
              <label>សាររបស់អ្នក<textarea name="message" required maxLength="5000" rows="5" placeholder="តើអ្នកត្រូវការជំនួយអ្វី?" /></label>
              <button className="button-primary" type="submit" disabled={submitting}>{submitting ? 'កំពុងផ្ញើ...' : 'ផ្ញើសារ'}</button>
            </form>
          ) : (
            <section className="contact-form contact-login-prompt">
              <h2>ចូលគណនីដើម្បីផ្ញើសារ</h2>
              <p>សូមចូលគណនី ឬបង្កើតគណនី ដើម្បីឲ្យយើងអាចឆ្លើយតបក្នុងទំព័រគណនីរបស់អ្នក។</p>
              <div><Link className="button-primary" to="/login">ចូលគណនី</Link><Link className="text-link" to="/register">បង្កើតគណនីថ្មី</Link></div>
            </section>
          )}
        </div>
        <section className="contact-social-panel" aria-labelledby="contact-socials-title">
          <div className="contact-socials">
            <h2 id="contact-socials-title">តាមដានយើងនៅលើបណ្តាញសង្គម</h2>
            <p>ភ្ជាប់ទំនាក់ទំនងជាមួយ PHONE KH តាមរយៈបណ្តាញសង្គមរបស់យើង។</p>
            <div className="contact-social-list">
              {socialPlatforms.map(({ name, url }) => (
                <a className="contact-social-item" href={url} key={name} target="_blank" rel="noopener noreferrer" aria-label={`PHONE KH on ${name}`}>
                  <span className={`contact-social-icon contact-social-${name.toLowerCase()}`}><SocialIcon platform={name} /></span>
                  <b>{name}</b>
                </a>
              ))}
            </div>
          </div>
          <div className="contact-qr">
            <QRCodeSVG value={contactUrl} size={156} level="M" includeMargin title="QR code for PHONE KH contact page" />
            <h3>ស្កេន QR ដើម្បីបើកទំព័រទំនាក់ទំនង</h3>
          </div>
        </section>
      </main>
    </TranslateTree>
  );
}
