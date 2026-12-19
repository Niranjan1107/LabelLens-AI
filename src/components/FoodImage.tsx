import React, { useState } from 'react';

const CATEGORY_FALLBACKS: Record<string, string> = {
  snacks: '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
  biscuits: '/src/assets/images/food_biscuits_snacks_1797094215810.jpg',
  chocolates: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  drinks: '/src/assets/images/food_drinks_noodles_1797094214674.jpg',
  cereals: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  bakery: '/src/assets/images/food_chocolate_cereals_1797094214989.jpg',
  instant: '/src/assets/images/food_drinks_noodles_1797094214674.jpg',
  healthy: '/src/assets/images/food_nuts_healthy_1797094215757.jpg',
};

interface FoodImageProps {
  src?: string | null;
  alt: string;
  category?: string;
  className?: string;
}

export const FoodImage: React.FC<FoodImageProps> = ({
  src,
  alt,
  category = 'snacks',
  className = '',
}) => {
  const fallbackSrc =
    CATEGORY_FALLBACKS[category] || '/src/assets/images/food_biscuits_snacks_1797094215810.jpg';
  const [imgSrc, setImgSrc] = useState<string>(src && src.trim() ? src : fallbackSrc);

  return (
    <img
      src={imgSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (imgSrc !== fallbackSrc) {
          setImgSrc(fallbackSrc);
        }
      }}
      className={className}
    />
  );
};
