import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { useShop } from '../context/useShop';
import { getProductImageUrl } from '../utils/productImage';
import { TranslateTree } from '../context/LanguageProvider';

function HomePage() {
  const { products, addToCart, apiError, loading, user } = useShop();
  const phones = products.filter((product) => product.category?.toLowerCase() === 'smartphone');
  const featured = [...phones].sort((first, second) => Number(second.price) - Number(first.price)).slice(0, 4);
  const chargers = products.filter((product) => product.category?.toLowerCase() === 'chargers');
  const [featuredPhoneIndex, setFeaturedPhoneIndex] = useState(0);
  const [showDevelopmentNotice, setShowDevelopmentNotice] = useState(true);
  const featuredPhone = phones.length ? phones[featuredPhoneIndex % phones.length] : null;

  useEffect(() => {
    if (phones.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const intervalId = window.setInterval(() => {
      setFeaturedPhoneIndex((index) => (index + 1) % phones.length);
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [phones.length]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setShowDevelopmentNotice(false), 5000);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <TranslateTree><main>
      <section className="hero-wrap">
        <div className="hero-copy">
          <h1 className="hero-title">
            <span className="hero-title-line">សូមស្វាគមន៍មកកាន់</span>
            <span className="hero-title-line hero-title-highlight">PHONE<em> KH</em></span>
          </h1>
          {showDevelopmentNotice && <div className="hero-development-alert" role="alert">
            <span className="hero-development-alert-icon" aria-hidden="true">⚠️</span>
            <div><strong>សេចក្តីជូនដំណឹង</strong><p>គេហទំព័រនេះកំពុងស្ថិតក្នុងដំណាក់កាលអភិវឌ្ឍន៍។ ផលិតផលភាគច្រើនអស់ស្តុក សូមកុំធ្វើការទិញ។</p></div>
          </div>}
        </div>
        <div className="hero-art">
          <div className="hero-orbit" />
          {featuredPhone && <div className="hero-product-frame" key={featuredPhone._id}>
            <img src={getProductImageUrl(featuredPhone.image, 1400)} alt={featuredPhone.name} />
          </div>}
          {featuredPhone && <div className="hero-product-caption">
            <span>{featuredPhone.brand || 'ស្មាតហ្វូន'}</span>
            <b>{featuredPhone.name}</b>
            <small>{[featuredPhone.storage, featuredPhone.ram && `RAM ${featuredPhone.ram}`].filter(Boolean).join(' · ')}</small>
            <strong>${Number(featuredPhone.price || 0).toLocaleString()}</strong>
          </div>}
        </div>
      </section>
      {apiError && !products.length && <div className="content-wrap demo-data-note">មិនអាចទាញទិន្នន័យពី Database បានទេ។ សូមពិនិត្យ backend និងការតភ្ជាប់ MongoDB។</div>}

      <section className="category-section content-wrap">
        <div className="section-heading"><div><h2>ស្វែងរកទូរស័ព្ទតាមម៉ូដែល</h2></div><Link className="text-link" to="/phones">មើលទាំងអស់</Link></div>
        {loading ? <p className="loading-note">រង់ចាំបន្តិច...</p> : phones.length ? <div className="phone-carousel" aria-label="បញ្ជីម៉ូដែលទូរស័ព្ទ">
          <div className="phone-carousel-track">
            {[false, true].map((duplicate) => <div className="phone-carousel-group" aria-hidden={duplicate || undefined} key={duplicate ? 'duplicate' : 'products'}>
              {phones.map((product) => <Link className="phone-carousel-card" to={`/products/${product._id}`} tabIndex={duplicate ? -1 : undefined} key={`${duplicate ? 'duplicate-' : ''}${product._id}`}>
                <div className="phone-carousel-image"><img src={getProductImageUrl(product.image, 700)} alt={duplicate ? '' : product.name} loading="lazy" /></div>
                <div className="phone-carousel-info"><span>{product.brand || 'ទូរស័ព្ទ'}</span><h3>{product.name}</h3><p>{[product.storage, product.ram && `RAM ${product.ram}`].filter(Boolean).join(' · ') || 'មើលលម្អិត'}</p><strong>${Number(product.price || 0).toLocaleString()}</strong></div>
              </Link>)}
            </div>)}
          </div>
        </div> : <p className="loading-note">មិនទាន់មានទូរស័ព្ទក្នុងបញ្ជីផលិតផលទេ។</p>}
      </section>

      <section className="charger-section content-wrap">
        <div className="section-heading"><div><h2>ឆ្នាំងសាក និងអាដាប់ទ័រ</h2></div><Link className="text-link" to="/products?category=Chargers">មើលឆ្នាំងសាក</Link></div>
        {loading ? <p className="loading-note">រង់ចាំបន្តិច...</p> : chargers.length ? <div className="products-grid">{chargers.slice(0, 4).map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} />)}</div> : <div className="charger-empty"><span aria-hidden="true">ϟ</span><p>ឆ្នាំងសាកថ្មីៗនឹងបង្ហាញនៅទីនេះ។</p></div>}
      </section>

      <section className="featured-section content-wrap">
        <div className="section-heading"><div><h2>ទូរស័ព្ទពេញនិយមតម្លៃខ្ពស់</h2></div><Link className="text-link" to="/phones">មើលទូរស័ព្ទទាំងអស់</Link></div>
        {loading ? <p className="loading-note">រង់ចាំបន្តិច...</p> : featured.length ? <div className="products-grid">{featured.map((product) => <ProductCard key={product._id} product={product} addToCart={addToCart} />)}</div> : <p className="loading-note">មិនមានផលិតផលក្នុង Database នៅឡើយទេ។</p>}
      </section>

      {!user && <section className="promo-banner content-wrap"><div><span>PHONE KH MEMBER</span><h2>ទទួលបានបទពិសោធន៍<br />ទិញទំនិញកាន់តែប្រសើរ</h2><p>ចូលរួមជាមួយយើង ដើម្បីទទួលបានព័ត៌មានថ្មីៗ និងការផ្ដល់ជូនពិសេស។</p><Link className="button-light" to="/register">បង្កើតគណនីឥឡូវនេះ</Link></div><div className="promo-art">PHONE<br /><strong>KH</strong></div></section>}
    </main></TranslateTree>
  );
}

export default HomePage;
