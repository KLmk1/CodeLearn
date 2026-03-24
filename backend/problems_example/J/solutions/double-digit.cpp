#include<stdio.h>
#include <stdlib.h>
int main()

{
	int  a, count;
	scanf("%d", &a);
	count=0;
	while (a>0)
	{a=a/10;
	count=count+1;
	}
	if (count==2) 	printf("YES");
	else printf("NO");
	return 0;
}
