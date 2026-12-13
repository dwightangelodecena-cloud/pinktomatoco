// The homepage's signature candles (the theme's data-default-picks): Sampaguita, Taro Milk Tea, If By Sea,
// Coffee Latte, Earl Grey, Sunny Mornings, Sweet Smoke.
export const SIGNATURE_CANDLES = [120, 133, 121, 139, 115, 113, 126];

// The site's built-in wording, matching the theme's homepage. Anything saved in the admin Content tab replaces these.
export const DEFAULT_CONTENT = {
  announcement: {
    items: [
      { text: 'Hand-poured in North Dakota', visible: true },
      { text: 'Natural coconut-soy wax candles', visible: true },
      { text: 'Natural cotton & crackling wooden wicks', visible: true },
      { text: 'Simple luxury. Handcrafted with purpose.', visible: true },
    ],
  },
  home: {
    heroEyebrow: 'Handcrafted in North Dakota',
    heroTitle: 'Our signature candles',
    heroText: 'Hand-poured in small batches with natural coconut-soy wax.',
    heroButton: 'Shop our candle collection',
    // Candles in the homepage hero (empty: the signature candles above).
    heroSlides: [],
    showValueProps: true,
    valueProps: [
      { title: 'Natural coconut-soy wax', text: 'A thoughtfully selected wax blend.' },
      { title: 'Natural cotton & wooden wicks', text: 'A warm glow and a comforting crackle.' },
      { title: 'Handcrafted in North Dakota', text: 'Individually crafted with care.' },
      { title: 'Handcrafted with purpose', text: 'Every purchase helps support our mission.' },
    ],
    productsEyebrow: 'Featured candles',
    productsTitle: 'Our most-loved scents',
  },
  shipping: {
    title: 'Shipping & Returns',
    sections: [
      {
        heading: 'Returns Policy',
        body: `You may return most new, unopened items within 30 days of delivery for a full refund. We'll also pay the return shipping costs if the return is a result of our error (you received an incorrect or defective item, etc.).

You should expect to receive your refund within four weeks of giving your package to the return shipper, however, in many cases you will receive a refund more quickly. This time period includes the transit time for us to receive your return from the shipper (5 to 10 business days), the time it takes us to process your return once we receive it (3 to 5 business days), and the time it takes your bank to process our refund request (5 to 10 business days).

If you need to return an item, please Contact Us with your order number and details about the product you would like to return. We will respond quickly with instructions for how to return items from your order.`,
      },
      {
        heading: 'Shipping',
        body: `We can ship to virtually any address in the world. Note that there are restrictions on some products, and some products cannot be shipped to international destinations.

When you place an order, we will estimate shipping and delivery dates for you based on the availability of your items and the shipping options you choose. Depending on the shipping provider you choose, shipping date estimates may appear on the shipping quotes page.

Please also note that the shipping rates for many items we sell are weight-based. The weight of any such item can be found on its detail page. To reflect the policies of the shipping companies we use, all weights will be rounded up to the next full pound.`,
      },
    ],
  },
  contact: {
    title: 'Contact Us',
    intro: "We're happy to answer questions or help you with returns.",
  },
  blog: {
    title: 'Blog',
    intro: '',
  },
  footer: {
    heading: 'Be part of the Pink Tomato family',
    text: 'Be the first to discover new fragrances, exclusive offers, seasonal collections and exciting updates.',
    address: 'Watford City, ND, United States, 5884',
    copyright: 'Pink Tomato Enterprises',
  },
  // Promotions: a section on the homepage and a strip on every product page. Each offer can be switched
  // on or off. Showing an offer here doesn't create the discount: that is set up in BigCommerce
  // (Marketing > Promotions), so the price actually drops at checkout.
  promos: {
    show: true,
    showOnProducts: true,
    eyebrow: 'Offers',
    title: 'A little something for you',
    items: [
      {
        on: true,
        badge: '10% OFF',
        title: 'Your first order',
        text: 'New to Pink Tomato? Enjoy 10% off your very first order of hand-poured candles.',
        code: '',
        image: '',
        button: 'Shop candles',
        link: '/shop-all/',
      },
    ],
    bundle: {
      on: false,
      title: 'Bundle promotions',
      text: 'Buy any candle size and any scent. Discounts are based on the total number of candles purchased and are calculated from the regular retail price.',
      tiers: [
        { qty: '1–5 candles', off: '20% off' },
        { qty: '6–15 candles', off: '30% off' },
        { qty: '16–25 candles', off: '40% off' },
        { qty: '26 candles and above', off: '50% off (wholesale pricing)' },
      ],
      note: 'Prices are calculated before taxes and shipping. Taxes and shipping fees are added at checkout.',
      image: '',
    },
  },
};
