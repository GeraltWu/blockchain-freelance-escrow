"""Cloud runtime: allow RPC-bound requests to run concurrently in one process."""

bind = '127.0.0.1:61061'
workers = 1
worker_class = 'gthread'
threads = 4
timeout = 45
accesslog = '-'
errorlog = '-'
