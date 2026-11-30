from django.core.cache import cache
from django.db.models.signals import m2m_changed, post_save
from django.dispatch import receiver

from apps.library.models import Author, Book, BookCopy, Category, Publisher


def invalidate_catalog_cache(*args, **kwargs) -> None:
    cache.delete_many(["catalog:metadata:authors", "catalog:metadata:categories", "catalog:metadata:publishers", "dashboard:summary"])


for model in (Book, BookCopy, Author, Category, Publisher):
    post_save.connect(invalidate_catalog_cache, sender=model)


@receiver(m2m_changed, sender=Book.authors.through)
@receiver(m2m_changed, sender=Book.categories.through)
def invalidate_book_relation_cache(**kwargs) -> None:
    invalidate_catalog_cache()
