const virtualCheckDocuments = ({ documents = [], photos = [] }) => {
  console.log('Virtually checking document authenticity...');

  return {
    hasEnoughDocuments: documents.length >= 2,
    hasEnoughPhotos: photos.length >= 3,
    isVerified: documents.length >= 2 && photos.length >= 3,
  };
};

module.exports = { virtualCheckDocuments };
