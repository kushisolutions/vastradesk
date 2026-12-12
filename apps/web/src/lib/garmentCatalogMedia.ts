const AVAILABLE_WEBP_ASSETS = new Set<string>([
  'alteration-sewing',
  'baby-romper',
  'backpack',
  'bedsheet',
  'belt',
  'blanket',
  'blouse',
  'boots',
  'cap-hat',
  'carpet-rug',
  'chinos',
  'cotton-saree',
  'curtain',
  'dance-costume',
  'dhoti-pancha',
  'dupatta',
  'express-laundry',
  'folding-starch',
  'formal-shirt',
  'formal-shoes',
  'gadwal-pattu-saree',
  'gown',
  'handbag',
  'heels',
  'hoodie',
  'innerwear',
  'jacket',
  'jeans',
  'kids-frock',
  'kurta',
  'kurti',
  'langa-voni',
  'lehenga',
  'lungi',
  'mosquito-net',
  'nehru-jacket',
  'nighty',
  'pillow-cover',
  'pochampally-saree',
  'polo-tshirt',
  'raincoat',
  'salwar',
  'sandals',
  'saree',
  'school-uniform',
  'sherwani',
  'shirt',
  'shorts',
  'skirt',
  'sofa-cover',
  'sports-shoes',
  'stain-sanitization',
  'suit',
  'suitcase',
  'sweater',
  't-shirt',
  'table-cloth',
  'towel',
  'track-pants',
  'two-piece-suit',
  'vest-banian',
  'wallet',
]);

export const DEFAULT_GARMENT_FALLBACK_IMAGE = '/garments/shirt.webp';

export function resolveGarmentImageUrl(
  name?: string | null,
  imageUrl?: string | null,
  slug?: string | null,
): string {
  const explicit = (imageUrl || '').trim();
  if (explicit) {
    if (explicit.startsWith('http://') || explicit.startsWith('https://') || explicit.startsWith('data:')) {
      return explicit;
    }
    if (explicit.startsWith('/garments/')) {
      const normalized = explicit.replace(/\.png$/i, '.webp');
      const key = normalized.replace('/garments/', '').replace(/\.webp$/i, '');
      if (AVAILABLE_WEBP_ASSETS.has(key)) {
        return normalized;
      }
    }
    return explicit;
  }

  const probe = `${slug || ''} ${name || ''}`.toLowerCase();

  // Specific multi-word or regional AP/TS matches first
  if (probe.includes('pochampally') || probe.includes('kalamkari') || probe.includes('mangalagiri')) {
    return '/garments/pochampally-saree.webp';
  }
  if (probe.includes('gadwal') || probe.includes('pattu') || probe.includes('kanjeevaram') || probe.includes('banarasi') || probe.includes('dharmavaram') || probe.includes('venkatagiri') || probe.includes('uppada') || probe.includes('narayanpet') || probe.includes('zari') || probe.includes('bridal saree') || probe.includes('wedding saree') || probe.includes('silk saree')) {
    return '/garments/gadwal-pattu-saree.webp';
  }
  if (probe.includes('cotton saree') || probe.includes('linen saree') || probe.includes('chiffon saree') || probe.includes('georgette saree') || probe.includes('organza saree') || probe.includes('synthetic saree')) {
    return '/garments/cotton-saree.webp';
  }
  if (probe.includes('half saree') || probe.includes('langa voni') || probe.includes('pavada')) {
    return '/garments/langa-voni.webp';
  }
  if (probe.includes('saree')) return '/garments/saree.webp';

  if (probe.includes('dhoti') || probe.includes('pancha') || probe.includes('angavastram')) {
    return '/garments/dhoti-pancha.webp';
  }
  if (probe.includes('lungi')) return '/garments/lungi.webp';
  if (probe.includes('sherwani') || probe.includes('indo-western')) return '/garments/sherwani.webp';
  if (probe.includes('nehru') || probe.includes('waistcoat')) return '/garments/nehru-jacket.webp';

  if (probe.includes('two-piece') || probe.includes('three-piece')) return '/garments/two-piece-suit.webp';
  if (probe.includes('suit') && !probe.includes('salwar') && !probe.includes('anarkali') && !probe.includes('punjabi') && !probe.includes('suitcase')) {
    return '/garments/suit.webp';
  }
  if (probe.includes('blazer') || probe.includes('coat') || probe.includes('jacket') || probe.includes('cardigan')) {
    return '/garments/jacket.webp';
  }
  if (probe.includes('raincoat')) return '/garments/raincoat.webp';
  if (probe.includes('hoodie') || probe.includes('sweatshirt')) return '/garments/hoodie.webp';
  if (probe.includes('sweater') || probe.includes('cashmere')) return '/garments/sweater.webp';

  if (probe.includes('polo')) return '/garments/polo-tshirt.webp';
  if (probe.includes('t-shirt') || probe.includes('tshirt')) return '/garments/t-shirt.webp';
  if (probe.includes('formal shirt')) return '/garments/formal-shirt.webp';
  if (probe.includes('vest') || probe.includes('banian')) return '/garments/vest-banian.webp';
  if (probe.includes('innerwear')) return '/garments/innerwear.webp';
  if (probe.includes('shirt') || probe.includes('top')) return '/garments/shirt.webp';

  if (probe.includes('jeans')) return '/garments/jeans.webp';
  if (probe.includes('track') || probe.includes('sportswear') || probe.includes('pajama')) {
    return '/garments/track-pants.webp';
  }
  if (probe.includes('shorts') || probe.includes('three-fourth')) return '/garments/shorts.webp';
  if (probe.includes('trouser') || probe.includes('pant') || probe.includes('chinos') || probe.includes('legging') || probe.includes('palazzo')) {
    return '/garments/chinos.webp';
  }

  if (probe.includes('kurti')) return '/garments/kurti.webp';
  if (probe.includes('kurta')) return '/garments/kurta.webp';
  if (probe.includes('lehenga')) return '/garments/lehenga.webp';
  if (probe.includes('blouse')) return '/garments/blouse.webp';
  if (probe.includes('dupatta') || probe.includes('shawl') || probe.includes('pashmina')) return '/garments/dupatta.webp';
  if (probe.includes('salwar') || probe.includes('churidar') || probe.includes('anarkali') || probe.includes('punjabi')) {
    return '/garments/salwar.webp';
  }
  if (probe.includes('gown') || probe.includes('evening dress') || probe.includes('party wear') || probe.includes('zardozi') || probe.includes('embroidered') || probe.includes('velvet') || probe.includes('sequined') || probe.includes('net dress')) {
    return '/garments/gown.webp';
  }
  if (probe.includes('skirt')) return '/garments/skirt.webp';
  if (probe.includes('night')) return '/garments/nighty.webp';
  if (probe.includes('dance') || probe.includes('kuchipudi') || probe.includes('bharatanatyam') || probe.includes('costume')) {
    return '/garments/dance-costume.webp';
  }

  if (probe.includes('romper')) return '/garments/baby-romper.webp';
  if (probe.includes('frock')) return '/garments/kids-frock.webp';
  if (probe.includes('school') || probe.includes('uniform')) return '/garments/school-uniform.webp';

  if (probe.includes('mosquito')) return '/garments/mosquito-net.webp';
  if (probe.includes('pillow') || probe.includes('cushion') || probe.includes('bolster')) return '/garments/pillow-cover.webp';
  if (probe.includes('sofa')) return '/garments/sofa-cover.webp';
  if (probe.includes('table') || probe.includes('apron')) return '/garments/table-cloth.webp';
  if (probe.includes('curtain')) return '/garments/curtain.webp';
  if (probe.includes('carpet') || probe.includes('rug') || probe.includes('mat') || probe.includes('wall hanging')) {
    return '/garments/carpet-rug.webp';
  }
  if (probe.includes('towel')) return '/garments/towel.webp';
  if (probe.includes('blanket') || probe.includes('comforter') || probe.includes('duvet') || probe.includes('quilt') || probe.includes('topper')) {
    return '/garments/blanket.webp';
  }
  if (probe.includes('bedsheet') || probe.includes('bedspread') || probe.includes('mattress')) {
    return '/garments/bedsheet.webp';
  }

  if (probe.includes('boot')) return '/garments/boots.webp';
  if (probe.includes('heel')) return '/garments/heels.webp';
  if (probe.includes('sandal') || probe.includes('slipper')) return '/garments/sandals.webp';
  if (probe.includes('formal shoes') || probe.includes('leather shoes') || probe.includes('loafer') || probe.includes('school shoes') || probe.includes('suede shoes')) {
    return '/garments/formal-shoes.webp';
  }
  if (probe.includes('shoe') || probe.includes('sneaker')) return '/garments/sports-shoes.webp';

  if (probe.includes('suitcase')) return '/garments/suitcase.webp';
  if (probe.includes('backpack') || probe.includes('school bag') || probe.includes('laptop bag') || probe.includes('travel bag') || probe.includes('duffel')) {
    return '/garments/backpack.webp';
  }
  if (probe.includes('handbag') || probe.includes('sling bag') || probe.includes('tote')) return '/garments/handbag.webp';
  if (probe.includes('wallet')) return '/garments/wallet.webp';
  if (probe.includes('belt')) return '/garments/belt.webp';
  if (probe.includes('cap') || probe.includes('hat')) return '/garments/cap-hat.webp';

  if (probe.includes('alteration') || probe.includes('stitch') || probe.includes('repair') || probe.includes('zip') || probe.includes('button') || probe.includes('hook') || probe.includes('seam') || probe.includes('hemming') || probe.includes('patchwork')) {
    return '/garments/alteration-sewing.webp';
  }
  if (probe.includes('express') || probe.includes('same-day') || probe.includes('next-day') || probe.includes('pickup') || probe.includes('delivery')) {
    return '/garments/express-laundry.webp';
  }
  if (probe.includes('starch') || probe.includes('fold') || probe.includes('hanger') || probe.includes('packaging') || probe.includes('cover')) {
    return '/garments/folding-starch.webp';
  }
  if (probe.includes('stain') || probe.includes('sanit') || probe.includes('odour') || probe.includes('odor') || probe.includes('perfume')) {
    return '/garments/stain-sanitization.webp';
  }

  return DEFAULT_GARMENT_FALLBACK_IMAGE;
}
