const GARMENT_ASSET_MAP: Record<string, string> = {
  // 29 redesigned .jpg files in garments/
  'alterations': '/garments/alterations.jpg',
  'banarasi-saree': '/garments/banarasi-saree.jpg',
  'bathrobe': '/garments/bathrobe.jpg',
  'belt': '/garments/belt.jpg',
  'blanket': '/garments/blanket.jpg',
  'blouse': '/garments/blouse.jpg',
  'carpet': '/garments/carpet.jpg',
  'chinos': '/garments/chinos.jpg',
  'curtain': '/garments/curtain.jpg',
  'dhoti': '/garments/dhoti.jpg',
  'dupatta': '/garments/dupatta.jpg',
  'gown': '/garments/gown.jpg',
  'handbag': '/garments/handbag.jpg',
  'jacket': '/garments/jacket.jpg',
  'kids-frock': '/garments/kids-frock.jpg',
  'lehenga': '/garments/lehenga.jpg',
  'pet-bed': '/garments/pet-bed.jpg',
  'pillow-cover': '/garments/pillow-cover.jpg',
  'quilt': '/garments/quilt.jpg',
  'salwar': '/garments/salwar.jpg',
  'sherwani': '/garments/sherwani.jpg',
  'shoes': '/garments/shoes.jpg',
  'shorts': '/garments/shorts.jpg',
  'sofa-cover': '/garments/sofa-cover.jpg',
  'suit': '/garments/suit.jpg',
  'toy': '/garments/toy.jpg',
  'two-piece-suit': '/garments/two-piece-suit.jpg',
  'undergarments': '/garments/undergarments.jpg',
  'vehicle-cover': '/garments/vehicle-cover.jpg',

  // Existing .webp files in garments/
  'alteration-sewing': '/garments/alteration-sewing.webp',
  'baby-romper': '/garments/baby-romper.webp',
  'backpack': '/garments/backpack.webp',
  'bedsheet': '/garments/bedsheet.webp',
  'boots': '/garments/boots.webp',
  'cap-hat': '/garments/cap-hat.webp',
  'carpet-rug': '/garments/carpet-rug.webp',
  'cotton-saree': '/garments/cotton-saree.webp',
  'dance-costume': '/garments/dance-costume.webp',
  'dhoti-pancha': '/garments/dhoti-pancha.webp',
  'express-laundry': '/garments/express-laundry.webp',
  'folding-starch': '/garments/folding-starch.webp',
  'formal-shirt': '/garments/formal-shirt.webp',
  'formal-shoes': '/garments/formal-shoes.webp',
  'gadwal-pattu-saree': '/garments/gadwal-pattu-saree.webp',
  'heels': '/garments/heels.webp',
  'hoodie': '/garments/hoodie.webp',
  'innerwear': '/garments/innerwear.webp',
  'jeans': '/garments/jeans.webp',
  'kurta': '/garments/kurta.webp',
  'kurti': '/garments/kurti.webp',
  'langa-voni': '/garments/langa-voni.webp',
  'lungi': '/garments/lungi.webp',
  'mosquito-net': '/garments/mosquito-net.webp',
  'nehru-jacket': '/garments/nehru-jacket.webp',
  'nighty': '/garments/nighty.webp',
  'pochampally-saree': '/garments/pochampally-saree.webp',
  'polo-tshirt': '/garments/polo-tshirt.webp',
  'raincoat': '/garments/raincoat.webp',
  'sandals': '/garments/sandals.webp',
  'saree': '/garments/saree.webp',
  'school-uniform': '/garments/school-uniform.webp',
  'shirt': '/garments/shirt.webp',
  'skirt': '/garments/skirt.webp',
  'sports-shoes': '/garments/sports-shoes.webp',
  'stain-sanitization': '/garments/stain-sanitization.webp',
  'suitcase': '/garments/suitcase.webp',
  'sweater': '/garments/sweater.webp',
  't-shirt': '/garments/t-shirt.webp',
  'table-cloth': '/garments/table-cloth.webp',
  'towel': '/garments/towel.webp',
  'track-pants': '/garments/track-pants.webp',
  'vest-banian': '/garments/vest-banian.webp',
  'wallet': '/garments/wallet.webp',
};

export const DEFAULT_GARMENT_FALLBACK_IMAGE = '/garments/shirt.webp';

function byKey(key: string): string {
  return GARMENT_ASSET_MAP[key] || DEFAULT_GARMENT_FALLBACK_IMAGE;
}

export function resolveGarmentImageUrl(
  name?: string | null,
  imageUrl?: string | null,
  slug?: string | null,
): string {
  const explicit = (imageUrl || '').trim();
  if (explicit) {
    if (
      explicit.startsWith('http://') ||
      explicit.startsWith('https://') ||
      explicit.startsWith('data:')
    ) {
      return explicit;
    }
    if (explicit.startsWith('/garments/')) {
      const key = explicit
        .replace(/^\/garments\//, '')
        .replace(/\.(png|jpg|jpeg|webp)$/i, '');
      if (GARMENT_ASSET_MAP[key]) {
        return GARMENT_ASSET_MAP[key];
      }
    }
    return explicit;
  }

  const probe = `${slug || ''} ${name || ''}`.toLowerCase();

  if (probe.includes('pochampally') || probe.includes('kalamkari') || probe.includes('mangalagiri')) {
    return byKey('pochampally-saree');
  }
  if (probe.includes('banarasi') || probe.includes('kanjeevaram')) {
    return byKey('banarasi-saree');
  }
  if (
    probe.includes('gadwal') ||
    probe.includes('pattu') ||
    probe.includes('dharmavaram') ||
    probe.includes('venkatagiri') ||
    probe.includes('uppada') ||
    probe.includes('narayanpet') ||
    probe.includes('zari') ||
    probe.includes('bridal saree') ||
    probe.includes('wedding saree') ||
    probe.includes('silk saree')
  ) {
    return byKey('gadwal-pattu-saree');
  }
  if (
    probe.includes('cotton saree') ||
    probe.includes('linen saree') ||
    probe.includes('chiffon saree') ||
    probe.includes('georgette saree') ||
    probe.includes('organza saree') ||
    probe.includes('synthetic saree')
  ) {
    return byKey('cotton-saree');
  }
  if (probe.includes('half saree') || probe.includes('langa voni') || probe.includes('pavada')) {
    return byKey('langa-voni');
  }
  if (probe.includes('saree')) return byKey('saree');

  if (probe.includes('dhoti') || probe.includes('pancha') || probe.includes('angavastram')) {
    return byKey('dhoti');
  }
  if (probe.includes('lungi')) return byKey('lungi');
  if (probe.includes('sherwani') || probe.includes('indo-western')) {
    return byKey('sherwani');
  }
  if (probe.includes('nehru') || probe.includes('waistcoat')) {
    return byKey('nehru-jacket');
  }

  if (probe.includes('two-piece') || probe.includes('two piece')) {
    return byKey('two-piece-suit');
  }
  if (
    probe.includes('suit') &&
    !probe.includes('salwar') &&
    !probe.includes('anarkali') &&
    !probe.includes('punjabi') &&
    !probe.includes('suitcase')
  ) {
    return byKey('suit');
  }
  if (
    probe.includes('blazer') ||
    probe.includes('coat') ||
    probe.includes('jacket') ||
    probe.includes('cardigan')
  ) {
    return byKey('jacket');
  }
  if (probe.includes('raincoat')) return byKey('raincoat');
  if (probe.includes('hoodie') || probe.includes('sweatshirt')) return byKey('hoodie');
  if (probe.includes('sweater') || probe.includes('cashmere')) return byKey('sweater');

  if (probe.includes('polo')) return byKey('polo-tshirt');
  if (probe.includes('t-shirt') || probe.includes('tshirt')) return byKey('t-shirt');
  if (probe.includes('formal shirt')) return byKey('formal-shirt');
  if (probe.includes('vest') || probe.includes('banian')) return byKey('vest-banian');
  if (probe.includes('undergarment')) return byKey('undergarments');
  if (probe.includes('innerwear')) return byKey('innerwear');
  if (probe.includes('bathrobe') || probe.includes('robe')) return byKey('bathrobe');
  if (probe.includes('shirt') || probe.includes('top')) return byKey('shirt');

  if (probe.includes('jeans')) return byKey('jeans');
  if (probe.includes('track') || probe.includes('sportswear') || probe.includes('pajama')) {
    return byKey('track-pants');
  }
  if (probe.includes('shorts') || probe.includes('three-fourth')) return byKey('shorts');
  if (
    probe.includes('trouser') ||
    probe.includes('pant') ||
    probe.includes('chinos') ||
    probe.includes('legging') ||
    probe.includes('palazzo')
  ) {
    return byKey('chinos');
  }

  if (probe.includes('kurti')) return byKey('kurti');
  if (probe.includes('kurta')) return byKey('kurta');
  if (probe.includes('lehenga')) return byKey('lehenga');
  if (probe.includes('blouse')) return byKey('blouse');
  if (
    probe.includes('dupatta') ||
    probe.includes('shawl') ||
    probe.includes('pashmina')
  ) {
    return byKey('dupatta');
  }
  if (
    probe.includes('salwar') ||
    probe.includes('churidar') ||
    probe.includes('anarkali') ||
    probe.includes('punjabi')
  ) {
    return byKey('salwar');
  }
  if (
    probe.includes('gown') ||
    probe.includes('evening dress') ||
    probe.includes('party wear') ||
    probe.includes('zardozi') ||
    probe.includes('embroidered') ||
    probe.includes('velvet') ||
    probe.includes('sequined') ||
    probe.includes('net dress')
  ) {
    return byKey('gown');
  }
  if (probe.includes('skirt')) return byKey('skirt');
  if (probe.includes('night')) return byKey('nighty');
  if (
    probe.includes('dance') ||
    probe.includes('kuchipudi') ||
    probe.includes('bharatanatyam') ||
    probe.includes('costume')
  ) {
    return byKey('dance-costume');
  }

  if (probe.includes('romper')) return byKey('baby-romper');
  if (probe.includes('frock')) return byKey('kids-frock');
  if (probe.includes('school') || probe.includes('uniform')) return byKey('school-uniform');

  if (probe.includes('mosquito')) return byKey('mosquito-net');
  if (
    probe.includes('pillow') ||
    probe.includes('cushion') ||
    probe.includes('bolster')
  ) {
    return byKey('pillow-cover');
  }
  if (probe.includes('sofa')) return byKey('sofa-cover');
  if (probe.includes('table') || probe.includes('apron')) return byKey('table-cloth');
  if (probe.includes('curtain')) return byKey('curtain');
  if (
    probe.includes('carpet') ||
    probe.includes('rug') ||
    probe.includes('mat') ||
    probe.includes('wall hanging')
  ) {
    return byKey('carpet');
  }
  if (probe.includes('towel')) return byKey('towel');
  if (probe.includes('quilt') || probe.includes('comforter') || probe.includes('duvet')) {
    return byKey('quilt');
  }
  if (probe.includes('blanket') || probe.includes('topper')) return byKey('blanket');
  if (
    probe.includes('bedsheet') ||
    probe.includes('bedspread') ||
    probe.includes('mattress')
  ) {
    return byKey('bedsheet');
  }

  if (probe.includes('pet bed') || probe.includes('pet-bed')) return byKey('pet-bed');
  if (
    probe.includes('vehicle cover') ||
    probe.includes('vehicle-cover') ||
    probe.includes('car cover') ||
    probe.includes('bike cover')
  ) {
    return byKey('vehicle-cover');
  }
  if (probe.includes('toy') || probe.includes('teddy') || probe.includes('plush')) {
    return byKey('toy');
  }

  if (probe.includes('boot')) return byKey('boots');
  if (probe.includes('heel')) return byKey('heels');
  if (probe.includes('sandal') || probe.includes('slipper')) return byKey('sandals');
  if (
    probe.includes('formal shoes') ||
    probe.includes('leather shoes') ||
    probe.includes('loafer') ||
    probe.includes('school shoes') ||
    probe.includes('suede shoes')
  ) {
    return byKey('formal-shoes');
  }
  if (probe.includes('shoe') || probe.includes('sneaker')) return byKey('shoes');

  if (probe.includes('suitcase')) return byKey('suitcase');
  if (
    probe.includes('backpack') ||
    probe.includes('school bag') ||
    probe.includes('laptop bag') ||
    probe.includes('travel bag') ||
    probe.includes('duffel')
  ) {
    return byKey('backpack');
  }
  if (probe.includes('handbag') || probe.includes('sling bag') || probe.includes('tote')) {
    return byKey('handbag');
  }
  if (probe.includes('wallet')) return byKey('wallet');
  if (probe.includes('belt')) return byKey('belt');
  if (probe.includes('cap') || probe.includes('hat')) return byKey('cap-hat');

  if (
    probe.includes('alteration') ||
    probe.includes('stitch') ||
    probe.includes('repair') ||
    probe.includes('zip') ||
    probe.includes('button') ||
    probe.includes('hook') ||
    probe.includes('seam') ||
    probe.includes('hemming') ||
    probe.includes('patchwork')
  ) {
    return byKey('alterations');
  }
  if (
    probe.includes('express') ||
    probe.includes('same-day') ||
    probe.includes('next-day') ||
    probe.includes('pickup') ||
    probe.includes('delivery')
  ) {
    return byKey('express-laundry');
  }
  if (
    probe.includes('starch') ||
    probe.includes('fold') ||
    probe.includes('hanger') ||
    probe.includes('packaging') ||
    probe.includes('cover')
  ) {
    return byKey('folding-starch');
  }
  if (
    probe.includes('stain') ||
    probe.includes('sanit') ||
    probe.includes('odour') ||
    probe.includes('odor') ||
    probe.includes('perfume')
  ) {
    return byKey('stain-sanitization');
  }

  return DEFAULT_GARMENT_FALLBACK_IMAGE;
}