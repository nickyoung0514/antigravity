from tortoise import fields, models

class User(models.Model):
    id = fields.UUIDField(pk=True)
    username = fields.CharField(max_length=50, unique=True)
    password_hash = fields.CharField(max_length=128, null=True)
    is_guest = fields.BooleanField(default=False)
    created_at = fields.DatetimeField(auto_now_add=True)
    last_login = fields.DatetimeField(auto_now_add=True)
    play_count = fields.IntField(default=0)

    class Meta:
        table = "users"

class GameRecord(models.Model):
    id = fields.UUIDField(pk=True)
    user = fields.ForeignKeyField('models.User', related_name='records')
    score = fields.IntField()
    played_at = fields.DatetimeField(auto_now_add=True)

    class Meta:
        table = "game_records"
