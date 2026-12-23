import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { AvatarPortrait } from "./AvatarPortrait.tsx";
import type { AvatarTraits } from "./avatar.ts";
import { featuredStoreProduct, findStoreProduct, storeCardPitch, storeCopy, storeFilters, storePortrait, storeSections, wardrobeStages, type StoreFilter, type StoreProduct, type StoreProductId } from "./premiumStore.ts";
import { toggleWardrobePiece, wardrobeItemsFor, wardrobeOpeningLook, type HairLengthFilter, type WardrobeSelection, type WardrobeSlot } from "./premiumWardrobe.ts";
import { wardrobeHairColors, wardrobeLiners } from "./premiumAvatarArt.ts";
import { WardrobeFilters } from "./WardrobeFilters.tsx";
import type { Language } from "./session.ts";
import { Icon, MenuTitle } from "./ui.tsx";
import vipImage from "../public/art/store/vip.webp";
import rentalsImage from "../public/art/store/rentals.webp";
import creatorImage from "../public/art/store/creator.webp";
import vampireImage from "../public/art/store/vampire.webp";
import actorImage from "../public/art/store/actor.webp";
import politicsImage from "../public/art/store/politics.webp";
import writerImage from "../public/art/store/writer.webp";
import aestheticsImage from "../public/art/store/aesthetics.webp";
import "./premium-store.css";

type Pack = Extract<StoreProduct, { category: "packs" }>;
type Collection = Extract<StoreProduct, { category: "wardrobe" }>;

const art: Record<Pack["id"], string> = {
  vip: vipImage, rentals: rentalsImage, creator: creatorImage, vampire: vampireImage,
  actor: actorImage, politics: politicsImage, writer: writerImage, aesthetics: aestheticsImage,
};

function ProductArt({ product, eager }: { product: StoreProduct; eager?: boolean }) {
  return product.category === "packs"
    ? <img src={art[product.id]} loading={eager ? "eager" : "lazy"} alt="" />
    : <AvatarPortrait look={storePortrait(product.presentation, null, 25, wardrobeOpeningLook[product.presentation])} />;
}

function StoreCard({ product, l, onOpen, featured, owned }: {
  product: StoreProduct; l: Language; onOpen: () => void; featured?: boolean; owned: boolean;
}) {
  return (
    <button type="button" className={featured ? "store-card store-featured" : "store-card"}
      data-testid={"store-product-" + product.id} aria-label={product.name[l]}
      style={{ "--store-accent": product.accent } as CSSProperties} onClick={onOpen}>
      <div className="store-card-art"><ProductArt product={product} eager={featured} /></div>
      <div className="store-card-copy">
        <strong>{product.name[l]}</strong>
        <span>{storeCardPitch(product.id)[l]}</span>
        <span className="store-card-action">
          {owned ? (l === "bg" ? "Купен" : "Owned") : (l === "bg" ? "Разгледай" : "Explore")}
          <Icon name="next" size={15} />
        </span>
      </div>
    </button>
  );
}

function PreviewScene({ product, l }: { product: Pack; l: Language }) {
  const [choice, setChoice] = useState<0 | 1>();
  const outcome = choice === undefined ? undefined : product.scene.choices[choice].outcome[l];
  return (
    <section className="store-panel store-scene" aria-label={storeCopy.scene[l]}>
      <h2><Icon name="sparkle" size={17} />{storeCopy.scene[l]}</h2>
      <p>{product.scene.prompt[l]}</p>
      {outcome ? <>
        <p className="store-outcome" role="status" data-testid="store-scene-outcome">{outcome}</p>
        <button type="button" className="store-secondary" onClick={() => setChoice(undefined)}>{storeCopy.tryAgain[l]}</button>
      </> : <div className="store-choices">
        {product.scene.choices.map(({ label }, index) =>
          <button type="button" className="store-choice" key={label.en} onClick={() => setChoice(index === 0 ? 0 : 1)}>
            {label[l]}<Icon name="next" size={16} />
          </button>)}
      </div>}
    </section>
  );
}

function WardrobeTryOn({ product, l, avatar, age }: { product: Collection; l: Language; avatar: AvatarTraits | null; age: number }) {
  const [previewAge, setPreviewAge] = useState(age >= 13 ? age : 25);
  const [selectedSlot, setSelectedSlot] = useState<WardrobeSlot>("hair");
  const [length, setLength] = useState<HairLengthFilter>("all");
  const [look, setLook] = useState<WardrobeSelection>(wardrobeOpeningLook[product.presentation]);
  const portrait = storePortrait(product.presentation, avatar, previewAge, look);
  const pieces = wardrobeItemsFor(product.presentation, selectedSlot, length);
  return (
    <section className="store-panel store-try-on" aria-labelledby="store-wardrobe-title">
      <h2 id="store-wardrobe-title"><Icon name="sparkle" size={17} />{storeCopy.tryOn[l]}</h2>
      <div className="store-preview-portrait" style={{ "--store-accent": product.accent } as CSSProperties}>
        <AvatarPortrait look={portrait} label={storeCopy.portrait[l]} />
      </div>
      <fieldset className="store-options">
        <legend>{storeCopy.age[l]}</legend>
        {wardrobeStages.map(stage => <button type="button" className="store-chip" key={stage.id}
          aria-pressed={stage.id === portrait.stage.id} onClick={() => setPreviewAge(stage.previewAge)}>
          {stage.id === "elder" ? (l === "bg" ? "Възрастен" : "Elder") : stage.label[l]}
        </button>)}
      </fieldset>
      <WardrobeFilters l={l} slot={selectedSlot} length={length} onSlot={setSelectedSlot} onLength={setLength} />
      <div className="store-piece-grid">
        {pieces.map(piece => {
          const dye = piece.slot === "hairColor" ? wardrobeHairColors[piece.id] : undefined;
          const liner = piece.slot === "liner" ? wardrobeLiners[piece.id].color : undefined;
          const swatch = dye ? `linear-gradient(120deg, ${dye.root ?? dye.shade}, ${dye.light})` : liner;
          return <button type="button" className="store-chip store-piece" key={piece.id} data-testid={"wardrobe-piece-" + piece.id}
            aria-pressed={look[piece.slot] === piece.id} onClick={() => setLook(current => toggleWardrobePiece(current, piece))}>
            {swatch && <span aria-hidden="true" className="wardrobe-swatch" style={{ background: swatch }} />}
            {piece.name[l]}
          </button>;
        })}
      </div>
      <button type="button" className="store-secondary" onClick={() => setLook({})}>{storeCopy.resetLook[l]}</button>
    </section>
  );
}

export function PremiumStore({ l, avatar, age, initialProduct, owned = [], onPlay, onClose }: {
  l: Language; avatar: AvatarTraits | null; age: number; initialProduct?: StoreProductId; owned?: readonly StoreProductId[]; onPlay?: (id: StoreProductId) => void; onClose: () => void;
}) {
  const [selected, setSelected] = useState<StoreProductId | undefined>(initialProduct);
  const product = findStoreProduct(selected);
  const [filter, setFilter] = useState<StoreFilter>("all");
  const heading = useRef<HTMLHeadingElement>(null);
  const featured = findStoreProduct(featuredStoreProduct)!;

  useLayoutEffect(() => {
    heading.current?.focus();
    heading.current?.closest(".game-layout")?.scrollTo(0, 0);
  }, [selected]);

  return <section className="premium-store store-catalog" aria-labelledby="premium-store-title" data-testid="premium-store">
    <div className="store-top">
      <MenuTitle back closeLabel={product ? (l === "bg" ? "Към магазина" : "Back to Store") : (l === "bg" ? "Назад" : "Back")}
        onClose={product ? () => setSelected(undefined) : onClose}>
        <h1 id="premium-store-title" ref={heading} tabIndex={-1}>{product?.name[l] ?? storeCopy.title[l]}</h1>
      </MenuTitle>
      {!product && <span className="store-bag"><Icon name="bag" size={21} /></span>}
    </div>

    {product ? <>
      <div className="store-product-hero" data-product={product.id} style={{ "--store-accent": product.accent } as CSSProperties}>
        <div className="store-detail-art"><ProductArt product={product} eager /></div>
        <div className="store-product-pitch">
          <span>{storeCopy.oneTime[l]}</span>
          <p>{product.pitch[l]}</p>
          {owned.includes(product.id) && onPlay
            ? <button type="button" className="primary-button" data-testid="premium-play" onClick={() => onPlay(product.id)}>
                {l === "bg" ? "Отвори в играта" : "Open in game"}
              </button>
            : <strong>{storeCopy.comingSoon[l]}</strong>}
        </div>
      </div>
      {product.category === "packs" ? <PreviewScene key={product.id} product={product} l={l} />
        : <WardrobeTryOn key={product.id} product={product} l={l} avatar={avatar} age={age} />}
      <section className="store-panel store-details">
        <h2>{storeCopy.included[l]}</h2>
        <ul>{product.features.map(feature => <li key={feature.en}><Icon name="check" size={17} />{feature[l]}</li>)}</ul>
        <h2>{storeCopy.entry[l]}</h2>
        <p>{product.entrance[l]}</p>
      </section>
    </> : <>
      <div className="store-filter" aria-label={l === "bg" ? "Каталог" : "Catalog"}>
        {storeFilters.map(tab => <button type="button" key={tab.id} aria-pressed={tab.id === filter}
          onClick={() => setFilter(tab.id)}>{tab.label[l]}</button>)}
      </div>
      {(filter === "all" || filter === "packs") && <StoreCard product={featured} l={l} featured
        owned={owned.includes(featured.id)} onOpen={() => setSelected(featured.id)} />}
      {storeSections.filter(section => filter === "all" || filter === section.id).map(section =>
        <section className="store-shelf" key={section.id}>
          <h2>{section.label[l]}</h2>
          <div className="store-grid">
            {section.products.map(id => <StoreCard key={id} product={findStoreProduct(id)!} l={l}
              owned={owned.includes(id)} onOpen={() => setSelected(id)} />)}
          </div>
        </section>)}
    </>}
    <p className="store-preview-note"><Icon name="key" size={15} />{storeCopy.previewNote[l]}</p>
  </section>;
}
