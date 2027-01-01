// Tenths after GO. These are also replayed as real touches on the shipped HUD.
export const routes={
  market:{30:'brake',65:'boost'},
  rail:{21:'right',25:'release',30:'right',35:'release',39:'right',43:'release'},
  canal:{8:'right',11:'release',17:'brake',49:'boost',53:'right',56:'release'},
  ice:{22:'brake',44:'boost'},
  shuttle:{15:'left',19:'release',25:'left',29:'release',34:'left',37:'release',42:'left',47:'release'},
  gravel:{19:'right',33:'boost'},
  jump:{13:'boost'},
  slalom:{15:'left',17:'release',22:'right',27:'release',35:'left',41:'release',51:'right',56:'boost'},
  magma:{28:'left',30:'release',35:'right',37:'release'},
  convoy:{20:'left',22:'release',27:'right',29:'release',48:'right',51:'release'}
} as const;
